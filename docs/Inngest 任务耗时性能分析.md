# Inngest 任务耗时性能分析：5m18s 都花在哪了

> 调研日期：2026-08-05 ｜ 适用项目：Sparksite（Inngest 4.14.0 + agent-kit 0.13.2 + e2b 2.38.0 + DeepSeek v4-flash）｜ 结论状态：**部分待验证**（日志证据确凿，step 级精确时间线因 dev server 未开 `--persist` 无法完整还原）

## 一句话结论

**一个"简单任务"跑 5m18s 的时间几乎全部耗在两类"重操作"上，而不是代码本身**：① **DeepSeek LLM 推理 + Agent 工具循环**（日志里 `process-summary` 单 step 分别耗时 **3.2min / 3.2min / 3.4min**，与 5m18s 直接对应）；② **E2B 沙箱冷启动**（`Sandbox.create` 拉模板/启动通常 30s–2min+）。同时日志暴露一个**结构性 bug：`NESTING_STEPS` 警告出现 3 次**——工具内 `step?.run` 与函数外层 `step.run` 嵌套，会让 Inngest 的持久化/重试语义失效。**优化顺序：先修嵌套 step（架构），再砍 LLM 轮次（算法），最后缓存沙箱（基建）。**

```mermaid
flowchart TB
    subgraph 证据[日志证据 .next-server.log]
        E1[process-summary step<br/>3.2min] --> E2[process-summary step<br/>3.2min] --> E3[process-summary step<br/>3.4min]
        W1[3x NESTING_STEPS 警告]
    end
    subgraph 推断[耗时来源推断]
        L1[DeepSeek 推理<br/>数十秒~数分钟/次] --> L2[Agent 工具循环<br/>多次推理 + 工具调用]
        S1[E2B Sandbox.create<br/>冷启动 30s~2min+]
        N1[嵌套 step<br/>持久化失效/额外开销]
    end
    E1 --> L1
    W1 --> N1
    L2 --> T[总耗时 5m18s]
    S1 --> T
```

## 背景与问题范围

- **现象**：一次 `test/hello.world`（或 summary）任务，Inngest Dev Server UI 显示 Duration **5m18s**。
- **目标**：统计出具体哪些环节耗时巨大，形成文档供后续优化，并发布 GitHub issue 跟踪。
- **证据来源**：`.next-server.log`（Next.js 请求日志）、`src/inngest/*.ts` 代码、Inngest Dev Server（无 `--persist`，run 明细不落盘）。

## 当前项目现状

| 环节 | 代码位置 | 耗时特征（推断） |
| --- | --- | --- |
| E2B 沙箱创建 | `functions.ts` `step.run("get-sandbox-id")` → `Sandbox.create` | 冷启动 30s–2min+（模板拉取/启动），**且 step 重试会重复创建** |
| LLM 推理 | `network.run(event.data.value)`（agent-kit，DeepSeek v4-flash） | 每次推理数十秒~数分钟；`maxIter: 15` 最坏可循环 15 轮 |
| Agent 工具循环 | `bash`/`read`/`write`/`edit` 四个工具，每个 `step?.run` | 每轮工具调用 = 一次 LLM 决策 + 一次 E2B 操作 |
| 沙箱重连 | `getSandbox(sandboxId)`（每次工具调用 `Sandbox.connect`） | 每次连接有握手开销 |
| 取预览 URL | `step.run("get-sandbox-url")` → `sandbox.getHost(3000)` | 等待沙箱内 dev server 就绪 |
| **嵌套 step（bug）** | `agent.ts` 外层 `step.run("run-code-agent")` + 工具内 `step?.run` | 日志 3 次 `NESTING_STEPS` 警告；持久化/重试语义失效 |

## 调研发现

### 1. 硬证据：单 step 3 分钟级（日志核实）

`.next-server.log` 中三次慢请求（这是 5m18s 的直接组成部分）：

```
95: POST /api/inngest?fnId=sparksite-development-process-summary&stepId=step 200 in 3.2min
96: POST /api/inngest?fnId=sparksite-development-process-summary&stepId=step 200 in 3.2min
97: POST /api/inngest?fnId=sparksite-development-process-summary&stepId=step 200 in 3.4min
```

- 全部是 **`process-code-task`**（兼容 `app/summary.requested`）的 `run-code-agent` step —— 即 `codeAgent.run(task)` 整个 Agent 循环。
- 三个 step 的 `application-code` 字段显示耗时全在**应用代码**（3.2min/3.4min），不是 Inngest 框架开销。
- 5m18s = 318s ≈ 3.2min(192s) + 3.4min(204s) 量级吻合（可能两次 run 或一次 run 含重试）。

**结论（事实）**：耗时大头是 `codeAgent.run()` 内部——**LLM 推理 + 工具调用循环**，不是 E2B 或 Inngest 本身（该函数 `agent.ts` 版本用宿主工具，未走 E2B）。

### 2. 结构性 bug：NESTING_STEPS（日志核实 + 代码定位）

```
Nested step tooling detected in "summary-agent"
code: 'NESTING_STEPS'
action: 'Avoid using step.* inside other step.* calls.'
```

- 出现 3 次，被警告对象是 summary/code agent。
- 代码定位：`agent.ts` 的 `processCodeTask` 把 `codeAgent.run()` 包进 `step.run("run-code-agent")`；而 `functions.ts`/`agent.ts` 的工具 handler 里又调用 `step?.run(...)`（`run-bash-command`/`read-files`/`write-files`/`edit-file`）——**step 嵌套 step**。
- 影响：Inngest 检测到嵌套后，内层 step 无法独立持久化/重试；外层失败重放时内层可能重复执行（写文件等副作用重复），且每次工具调用都变成一次新的请求往返。

### 3. 推断：耗时的组成（无精确 step 明细，标注为推断）

依据官方文档（函数生命周期/重试见 `docs/Inngest Lifecycle 概念澄清与使用指南.md`）+ 代码结构推断：

| 组成 | 估算 | 依据 |
| --- | --- | --- |
| DeepSeek 推理（每轮） | 30s–2min | 日志 `summaryAgent output` 一次推理即数分钟级（见 `POST ...process-summary 200 in 3.2min`） |
| Agent 循环轮次 | 1–15 轮（`maxIter: 15`） | `functions.ts` `createNetwork({ maxIter: 15 })`；router 只在 `taskSummary` 出现时停 |
| 工具调用往返 | 每轮 +数秒 | 每个工具 = 一次 E2B 操作 + 可能的嵌套 step 开销 |
| E2B 冷启动（若走 `helloWorld`） | 30s–2min+ | E2B 官方沙箱启动特性（见 `docs/e2b Sandbox.md`） |
| 取 URL/等 dev server | 10–60s | `getHost(3000)` 需沙箱内 next dev 就绪 |

**注意（待验证）**：本次 5m18s 是 `process-summary`（agent.ts 宿主工具版）还是 `helloWorld`（functions.ts E2B 版）？日志只显示 `process-summary` 的 3.2min step，但 UI 的 5m18s 可能来自 `helloWorld`（E2B 路径）。**下次复现请开 `inngest dev --persist` 或直接看 Dev Server UI 的 step 时间线确认。**

### 4. 与官方建议的对照

- Inngest 官方强调**副作用必须放 step 内且幂等**、重试从 checkpoint 恢复（[Inngest Steps](https://www.inngest.com/docs/learn/inngest-steps)）——嵌套 step 破坏这一保证。
- AgentKit 官方建议工具内用 `step.run` 包裹可重试操作，但**函数级 step 与工具级 step 不能嵌套**——需要拆成"函数只调 Agent、Agent 的工具自成函数"或去掉内层 step。

## 与本项目的集成/影响

1. **修嵌套 step（最高优先，架构 bug）**：`agent.ts` 的 `processCodeTask` 去掉外层 `step.run("run-code-agent")`（Agent 内部工具已自带 step），或把工具拆成独立 Inngest 函数（`docs/Inngest Agent Tools 集成指南.md` 方案 B 多步工具）。
2. **砍 Agent 循环轮次**：`maxIter: 15` 过宽——按任务类型收紧（如 3–5）；router 的终止条件 `taskSummary` 依赖模型输出 `<task_summary>`，模型没输出就会跑满 15 轮。
3. **E2B 沙箱复用**：`Sandbox.create` 冷启动昂贵且 step 重试会重复创建——考虑会话级复用/超时保活（`docs/e2b Sandbox.md` 有生命周期建议），或至少把创建放独立函数避免重试重复。
4. **加可观测**：落地 `docs/Inngest Lifecycle 概念澄清与使用指南.md` 方案 B 的 `ObservabilityMiddleware`（`onStepStart`/`onRunComplete` 打点），下次直接看 step 时间线定位。
5. **幂等检查**：`write-files`/`edit-file` 若被嵌套 step 重放会重复写——修嵌套后同时消除。

## 推荐方案与取舍

| 方案 | 目标 | 预期收益 | 代价/风险 | 建议 |
| --- | --- | --- | --- | --- |
| A. 修嵌套 step（`processCodeTask` 去外层 step.run） | 恢复持久化/重试语义 | 消除重放副作用、请求往返 | 需回归测试 | **第一步，必做** |
| B. `maxIter` 收紧 + router 终止条件加强 | 减少 LLM 轮次 | 每轮省 30s–2min，可能从 5min → 1min | 任务复杂时可能提前终止 | **第二步** |
| C. E2B 沙箱复用/保活 | 消除冷启动 | 省 30s–2min | 资源占用、超时管理 | 第三步，`helloWorld` 路径 |
| D. 加 Observability Middleware | 精确定位下次耗时 | 下次直接看 step 明细 | 少量代码 | 与 A 同时做 |
| E. 模型/参数优化（如更小模型、低 thinking） | 降低单次推理延迟 | 每轮省数十秒 | 质量可能下降 | 与 B 一起评估 |

**决策原则**：先修"错"（A），再降"量"（B），再省"冷"（C），最后才动模型（E）。

## 落地步骤

1. **修嵌套 step**：`src/inngest/agent.ts` `processCodeTask` 中删掉外层 `step.run("run-code-agent")`，直接 `await codeAgent.run(task)`（工具内 step 保留）；`helloWorld` 同理（`network.run` 未包 step，工具内已包——保持）。
2. **加可观测**：按 `docs/Inngest Lifecycle 概念澄清与使用指南.md` 落地步骤新建 `src/inngest/middleware.ts` 并注册。
3. **收紧循环**：`functions.ts` `createNetwork` 的 `maxIter` 15 → 3~5；router 增加"无进展即停"逻辑。
4. **复测**：`make dev-all` → 触发 `test/hello.world` 和 `app/summary.requested` → 对比 Duration，确认不再出现 3min+ 单 step 与 `NESTING_STEPS` 警告。
5. **（后续）沙箱复用**：评估会话级 `Sandbox` 缓存，`helloWorld` 路径复用而非每次 create。

## 风险、限制与待确认项

- **待确认（关键）**：5m18s 具体是哪条函数路径（`process-summary` 或 `helloWorld`/E2B）——建议复现时用 Dev Server UI step 时间线或 `--persist` 确认；本文按日志证据推断为 Agent 循环（LLM+工具）为主。
- **待确认**：DeepSeek v4-flash 单次推理实际延迟（无客户端计时埋点）——可加 `console.time` 或 middleware 打点实测。
- **待确认**：E2B 冷启动在当前网络环境的实际耗时（可脚本计时 `Sandbox.create` 到 `ready`）。
- **风险**：去掉外层 `step.run` 后，Agent 循环不再整体可重试——需确保工具级 step 覆盖关键副作用（这正是官方推荐的拆法）。
- **范围**：本文只做统计分析，未改动业务代码（按用户"先统计再优化"的要求）。

## 参考资料

1. Inngest 官方文档 — Steps in Inngest（checkpoint、重试、幂等）：<https://www.inngest.com/docs/learn/inngest-steps> （访问日期 2026-08-05）
2. Inngest 官方文档 — How Inngest Functions Execute（step 执行模型）：<https://www.inngest.com/docs/learn/how-functions-are-executed> （访问日期 2026-08-05）
3. 本项目性能证据 — `.next-server.log`（3.2min/3.4min step、NESTING_STEPS×3）（访问日期 2026-08-05）
4. 本项目代码 — `src/inngest/functions.ts`、`src/inngest/agent.ts`、`src/inngest/utils.ts`（访问日期 2026-08-05）
5. 本项目相关文档 — `docs/Inngest Lifecycle 概念澄清与使用指南.md`（middleware/生命周期）、`docs/Inngest Agent Tools 集成指南.md`（多步工具）、`docs/e2b Sandbox.md`（沙箱生命周期）（访问日期 2026-08-05）
