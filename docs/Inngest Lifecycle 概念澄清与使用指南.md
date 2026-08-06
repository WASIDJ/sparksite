# Inngest Lifecycle 概念与使用指南

> 调研日期：2026-08-05 ｜ 适用项目：Sparksite（Inngest 4.14.0 + @inngest/agent-kit 0.13.2 + Next.js 16.2.12）｜ 结论状态：**已验证**（本地类型确认 + 官方文档交叉核对）

## 一句话结论

**Inngest 生态里的 "lifecycle" 分三层，各管一件事**：

1. **函数运行生命周期（Function/Run Lifecycle）** —— durable steps 的触发 → 执行 → checkpoint → 重试 → 完成/失败，由 Inngest 引擎自动管理；
2. **Middleware 生命周期钩子（Middleware Lifecycle）** —— 在函数运行各阶段插代码（`onRunStart` / `onStepStart` / `onRunComplete`），用于日志、监控、依赖注入；
3. **AgentKit 生命周期钩子（Agent Lifecycle）** —— 在 **Agent 推理调用**各阶段插代码（`enabled` / `onStart` / `onResponse` / `onFinish`），用于改写提示词、审查模型输出、拦截工具调用。

三者关系：**函数生命周期是"引擎行为"（自动）→ Middleware 是"函数级插手"（横切）→ Agent Lifecycle 是"Agent 级插手"（业务相关）**。本项目当前只用了第 1 层（`step.run`），第 2、3 层均未使用。

```mermaid
flowchart TB
    subgraph L1[1. 函数运行生命周期 · 引擎自动管理]
        T[触发事件] --> S1[step.run 执行]
        S1 -->|checkpoint 持久化| S2[下一步骤]
        S2 -->|失败| R[自动重试<br/>从失败步骤恢复]
        S2 --> C[完成 / 失败]
    end
    subgraph L2[2. Middleware 生命周期 · 函数级]
        M1[onRunStart] --> M2[onStepStart/Complete/Error]
        M2 --> M3[onRunComplete/onRunError]
    end
    subgraph L3[3. AgentKit Lifecycle · Agent 级]
        A1[onStart<br/>改写提示词] --> A2[推理调用]
        A2 --> A3[onResponse<br/>审查/拦截工具调用]
        A3 --> A4[工具执行]
        A4 --> A5[onFinish<br/>改写最终结果]
    end
    T -.->|钩子| M1
    A2 -.->|钩子| M2
```

## 背景与问题范围

- **问题**：Inngest 文档中 "lifecycle" 一词散落在函数执行、Middleware、AgentKit 三处，含义各不相同；团队需要一份统一认知与可落地的使用指南。
- **范围**：① 三层 lifecycle 的准确定义与官方出处；② 各自的使用方式与 API（对照本地 4.14.0 / 0.13.2 类型）；③ 与本项目现有代码的集成点；④ 落地顺序建议。
- **修正**：本文档同时修正此前 `docs/Inngest Agent Tools 集成指南.md` 中"`createTool` 支持 lifecycle hooks（onStart/onFinish）"的表述——**经本地 0.13.2 类型核实，lifecycle 是 Agent 级（`createAgent`），`Tool` 类型没有 lifecycle 字段**。

## 当前项目现状

| 项 | 现状 | 证据 |
| --- | --- | --- |
| 第 1 层：函数生命周期 | ✅ `step.run` 包裹 agent/沙箱调用，依赖引擎 checkpoint/重试 | `src/inngest/functions.ts` |
| 第 2 层：Middleware | ❌ 未使用（client.ts 注释说明"无需额外 middleware"） | `src/inngest/client.ts` |
| 第 3 层：Agent Lifecycle | ❌ `createAgent` 未传 `lifecycle`（`codeAgent`、`helloWorld` 均无） | `src/inngest/agent.ts`、`src/inngest/functions.ts` |
| Agent 编排 | `codeNetwork` + 自定义 router（DeepSeek V4 不能用默认路由） | `src/inngest/agent.ts` |
| 事件链路 | `test/hello.world` → `helloWorld`；`app/code.task` → `processCodeTask` | `src/inngest/*.ts` |

## 调研发现

### 1. 函数运行生命周期（Run Lifecycle）—— 引擎行为，自动

官方把函数执行描述为 checkpoint 工作流（[How Inngest Functions Execute](https://www.inngest.com/docs/learn/how-functions-are-executed)、[Inngest Steps](https://www.inngest.com/docs/learn/inngest-steps)、[Retries](https://www.inngest.com/docs/features/inngest-functions/error-retries/retries)）：

**触发 → 执行一个 step → 持久化结果 → 重入 handler → 跳过已完成 step → 只重试失败的 step → 完成或失败处理。**

关键事实（影响编码方式）：

- 默认 **5 次尝试（1 次 + 4 次重试）**，每个 step 独立计数，`retries` 可配置
- 重试**从失败 checkpoint 恢复**，成功的 step 不重跑 → 副作用（写文件、发请求）必须放 step 内且**幂等**
- 重试耗尽抛 `StepError`，可 catch 做回滚；`NonRetriableError` 跳过重试；`inngest/function.failed` 事件/`onFailure` 做告警（[Step Rollbacks](https://www.inngest.com/docs/features/inngest-functions/error-retries/rollbacks)）

本项目 `helloWorld` 正好体现：`step.run("get-sandbox-id")` → `codeAgent.run()` → `step.run("get-sandbox-url")`，中途失败从断点续跑。

### 2. Middleware 生命周期（函数级钩子）—— 横切关注点

官方概念：Middleware 是**类继承 `Middleware.BaseMiddleware`**、按运行阶段定义钩子的横切机制（[Inngest Middleware](https://www.inngest.com/docs/features/middleware)、[v4 Lifecycle 参考](https://www.inngest.com/docs/reference/typescript/v4/middleware/lifecycle)）。**本地 4.14.0 类型确认**的完整钩子：

| 钩子 | 触发时机 | 用途 |
| --- | --- | --- |
| `onRegister`（static） | 注册时一次性 | 建立 DB 连接 |
| `transformFunctionInput` | 入参传入前 | 改写/校验入参 |
| `wrapFunctionHandler` | handler 执行前 | 包裹执行（事务等） |
| `onRunStart` | 函数运行开始 | `[run:start]` 日志 |
| `onStepStart` / `onStepComplete` / `onStepError` | 每 step | step 级监控 |
| `onRunComplete` / `onRunError` | 函数完成/出错 | 指标、告警 |

官方 v4 示例确认此 API（[Middleware Examples](https://www.inngest.com/docs/reference/typescript/middleware/examples)）。**每个请求新建 middleware 实例**，实例属性可安全存 per-request 状态。

### 3. AgentKit 生命周期（Agent 级钩子）—— 围绕推理调用

官方 `createAgent` 的 `lifecycle` 提供 4 个钩子（[createAgent 参考](https://agentkit.inngest.com/reference/create-agent)），**本地 0.13.2 类型确认**：

```ts
// node_modules/@inngest/agent-kit/dist/agent-Prh3eG94.d.ts (1310-1344)
interface Lifecycle<T extends StateData> {
  enabled?: (args) => MaybePromise<boolean>;   // 按 network state 启用/禁用该 agent
  onStart?: (args) => MaybePromise<{ prompt, history, stop }>;  // 推理前：改提示词或中止
  onResponse?: (args) => MaybePromise<AgentResult>;  // 推理后、工具执行前：审查/拦截工具调用
  onFinish?: (args) => MaybePromise<AgentResult>;    // 含工具结果后：改写最终结果（存 network history）
}
```

执行顺序：`onStart` → 模型推理 → `onResponse`（可拒绝工具调用）→ 工具 handler → `onFinish`（结果入 network state）。

**⚠️ 修正**：此前文档误写 "`createTool` 支持 lifecycle（onStart/onFinish）"——本地类型核实 `Tool` 类型**没有** lifecycle 字段（只有 `name/description/parameters/mcp/strict/handler`），`onStart/onResponse/onFinish` 全部是 **Agent 级**。工具级横切逻辑应写在 handler 内或包一层 wrapper。

### 4. 三层 lifecycle 的对比

| 维度 | 函数运行 Lifecycle | Middleware | AgentKit Lifecycle |
| --- | --- | --- | --- |
| 归属 | Inngest 引擎（自动） | Inngest SDK（代码） | AgentKit（代码） |
| 粒度 | 函数/step | 函数/step | Agent 推理轮次 |
| 典型用途 | 重试、checkpoint、恢复 | 日志、监控、DI、错误处理 | 提示词注入、工具调用审查、结果改写 |
| 本项目状态 | ✅ 在用 | ❌ 未用 | ❌ 未用 |

## 与本项目的集成/影响

1. **第 1 层已达标（事实）**：`step.run` 用法正确；若要更稳，检查副作用幂等（`write-files` 每次重写全量内容，幂等 ✅；`Sandbox.create` 在 `get-sandbox-id` step 内，若该 step 重试会重复建沙箱——**建议确认 E2B 创建是否幂等或加去重**）。
2. **第 2 层（Middleware）最易落地**：为 `processCodeTask`/`helloWorld` 加 `ObservabilityMiddleware`，`onRunStart`/`onStepStart`/`onRunComplete` 打点；配合 Realtime 把进度推给前端（`src/app/page.tsx` 目前只发事件看 toast）。
3. **第 3 层（Agent Lifecycle）与现有 router 互补**：DeepSeek V4 不能用默认 LLM 路由（`agent.ts` 注释），但 `lifecycle` 是**代码钩子**不受此限制——可用 `onResponse` 拒绝危险工具调用（如沙箱外命令）、`onStart` 注入上下文。
4. **修正文档引用**：`docs/Inngest Agent Tools 集成指南.md` 中 "createTool lifecycle hooks" 表述需更正为 Agent 级。

## 推荐方案与取舍

| 方案 | 适用场景 | 优势 | 代价/风险 | 对本项目建议 |
| --- | --- | --- | --- | --- |
| A. 保持现状（只用 step.run） | 本地开发、函数少 | 零代码 | 不可观测 | 当前够用 |
| B. 加 Observability Middleware | 排查/监控函数运行 | 官方推荐、不改业务代码 | 每 run/step 触发，注意日志量 | **第一步**（代码见落地步骤） |
| C. AgentKit `lifecycle` 审查工具调用 | 想拦截危险操作（如禁止 rm -rf） | 代码级、与 router 互补 | 需设计审查逻辑 | 第二步，配合 E2B 沙箱工具 |
| D. Middleware + Realtime 推前端 | 用户可见任务进度 | 体验质变 | 前端改造量中等 | 第三步，与 Agent 进度展示一起做 |

**决策原则**：先要"看得见"（B）→ 再要"拦得住"（C）→ 最后要"看得到过程"（D）。

## 落地步骤

1. **新建 `src/inngest/middleware.ts`**（方案 B）：

```ts
import { Middleware } from "inngest";

export class ObservabilityMiddleware extends Middleware.BaseMiddleware {
  id = "o11y";
  onRunStart({ functionInfo }: Middleware.OnRunStartArgs) {
    console.log(`[run:start] ${functionInfo.id}`);
  }
  onStepStart({ stepInfo }: Middleware.OnStepStartArgs) {
    console.log(`[step:start] ${stepInfo.id}`);
  }
  onRunComplete({ functionInfo }: Middleware.OnRunCompleteArgs) {
    console.log(`[run:complete] ${functionInfo.id}`);
  }
  onRunError({ error }: Middleware.OnRunErrorArgs) {
    console.error(`[run:error] ${error}`);
  }
}
```

1. **在 `src/inngest/client.ts` 注册**（client 级 = 全部函数生效）：

```ts
export const inngest = new Inngest({
  id: "sparksite-development",
  middleware: [new ObservabilityMiddleware()],
});
```

1. **（可选）Agent Lifecycle 示例**（方案 C）——在 `src/inngest/functions.ts` 的 `codeAgent` 加：

```ts
lifecycle: {
  onResponse: ({ result }) => {
    // 审查工具调用：禁止危险命令
    const calls = result.output.filter((m) => m.type === "tool-call");
    if (calls.some((c) => c.toolName === "bash" && /rm -rf/.test(c.arguments.command))) {
      throw new Error("Blocked dangerous command");
    }
    return result;
  },
},
```

1. **验证**：`make dev-all` → Dev Server UI（`http://localhost:8288`）触发 `test/hello.world` → 观察 `[run:start]`/`[step:start]`/`[run:complete]` 日志与 Agent 行为。

> 注：以上示例为官方 API 形态，`LifecycleArgs` 字段名以本地类型为准（`onResponse` 的 `result.output` 为 `Message[]`，需按实际类型写过滤）。

## 风险、限制与待确认项

- **待验证**：`Middleware.OnRunErrorArgs` 等参数类型字段名，以本地 4.14.0 `components/middleware/middleware.d.ts` 为准——示例为官方文档形态，未在本项目实测。
- **待验证**：Agent Lifecycle `onResponse` 中 `result.output` 的消息类型（`ToolCallMessage`？）——本地 0.13.2 类型里 `AgentResult.output: Message[]`，过滤 tool-call 的具体字段需现场确认。
- **E2B 幂等性（待确认）**：`helloWorld` 的 `get-sandbox-id` step 若重试会重复 `Sandbox.create`——需确认 E2B 创建是幂等/可去重，或把创建逻辑设计为"存在则复用"。
- **性能**：Middleware 每 run/每 step 触发，生产建议只保留 `onRunError` 或加采样。
- **DeepSeek 限制**：V4 思考模式不支持 `tool_choice`——不影响 lifecycle（代码钩子），但影响默认 LLM 路由，router 必须保持代码路由（`agent.ts` 注释已注明）。
- **文档修正**：`docs/Inngest Agent Tools 集成指南.md` 中 "createTool lifecycle" 表述待更正为 Agent 级 lifecycle。

## 参考资料

1. Inngest 官方文档 — How Inngest Functions Execute（checkpoint 生命周期）：<https://www.inngest.com/docs/learn/how-functions-are-executed> （访问日期 2026-08-05）
2. Inngest 官方文档 — Steps in Inngest（step 生命周期、幂等、恢复）：<https://www.inngest.com/docs/learn/inngest-steps> （访问日期 2026-08-05）
3. Inngest 官方文档 — Automatic Retries / Step Rollbacks（重试与失败处理）：<https://www.inngest.com/docs/features/inngest-functions/error-retries/retries> 、<https://www.inngest.com/docs/features/inngest-functions/error-retries/rollbacks> （访问日期 2026-08-05）
4. Inngest 官方文档 — Middleware（生命周期钩子）：<https://www.inngest.com/docs/features/middleware> 、TypeScript v4 Lifecycle 参考：<https://www.inngest.com/docs/reference/typescript/v4/middleware/lifecycle> （访问日期 2026-08-05）
5. Inngest AgentKit 官方文档 — createAgent（Agent 级 lifecycle：onStart/onResponse/onFinish/enabled）：<https://agentkit.inngest.com/reference/create-agent> （访问日期 2026-08-05；已与本地 agent-kit@0.13.2 类型交叉核对）
6. 本项目代码：`src/inngest/client.ts`、`src/inngest/functions.ts`、`src/inngest/agent.ts`、`src/app/api/inngest/route.ts`、`Makefile`（访问日期 2026-08-05）
