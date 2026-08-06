# Inngest Agent Tools 集成指南

> 调研日期：2026-08-05 ｜ 适用项目：Sparksite（Next.js 16.2.12 + Inngest 4.14.0 + @inngest/agent-kit 0.13.2 + @inngest/ai 0.1.6 + e2b 2.38.0 + zod 4.4.3）｜ 结论状态：**部分待验证**（API 形态已对照本地 node_modules 类型与官方文档核实；HITL / Realtime 落地需按本方案编码验证）

## 一句话结论

**AgentKit 的"工具"（`createTool`）就是给 Agent 装"手"的地方：把每个能力封装成 `{ name, description, parameters(Zod), handler }`，并在 handler 里用 Inngest 的 `step` 获得持久化、重试、HITL 审批与实时进度推送，从而把"Agent 体验"从"点按钮等结果"升级为"看得到它每一步在干什么、危险操作先问你"**。本项目已有一个正确的起步形态（`src/inngest/agent.ts` 的 4 个宿主工具），下一步是按官方模式拆出"多步工具"、加 HITL 审批、接 Realtime 流式进度。

```mermaid
flowchart LR
    U[用户/页面] -->|事件 app/code.task| F[Inngest 函数<br/>processCodeTask]
    F --> S[step.run<br/>durable 持久化]
    S --> A[codeAgent<br/>工具循环]
    A --> T1[工具: run_command]
    A --> T2[工具: read_file]
    A --> T3[工具: write_file]
    A --> T4[工具: list_files]
    T1 -.->|step.realtime.publish| R[前端订阅<br/>进度/工具调用]
    T3 -.->|step.waitForEvent| H[HITL 审批<br/>用户确认后放行]
    H --> A
    R --> U
```

## 背景与问题范围

- **问题**：Agent 能力有限，只能"说"不能"做"。给 Agent 加工具（tool）才能让它查库、跑命令、写文件、调外部 API，这是"更好的 agent 体验"的核心（可感知进度、可干预、可信任）。
- **范围**：① AgentKit 工具机制与最佳实践（`createTool` 签名、handler 的 `step`、lifecycle hooks、MCP）；② 多步工具（工具即 Inngest 函数）；③ HITL 人工审批；④ Realtime 流式推送；⑤ 与本项目现有代码的对照与改造路径。
- **前提**：项目已装 `@inngest/agent-kit@0.13.2`、`@inngest/use-agent@0.4.0`、`inngest@4.14.0`（内置 realtime）。E2B 沙箱集成进行中（见 `docs/E2B Inngest 集成.md`）。

## 当前项目现状

| 项 | 现状 | 文件 |
| --- | --- | --- |
| Agent | `codeAgent`，DeepSeek v4-flash，自定义 system 提示 | `src/inngest/agent.ts` |
| 工具 | 4 个宿主工具：`run_command` / `read_file` / `write_file` / `list_files` | `src/inngest/agent.ts` |
| 工具错误处理 | 每个工具 try/catch，把 `{ ok:false, error }` **作为结果返回给模型**（不抛异常）—— ✅ 正确做法 | `src/inngest/agent.ts` |
| Agent 编排 | `codeNetwork`，自定义 router（DeepSeek V4 思考模式不支持 tool_choice，不能用默认 LLM 路由） | `src/inngest/agent.ts` |
| Inngest 函数 | `processCodeTask`：整个 `codeAgent.run()` 包在一个 `step.run("run-code-agent")` 里 | `src/inngest/agent.ts` |
| 工具执行环境 | 全部在**宿主机**执行（`exec` / `fs/promises`）—— 安全风险已识别，E2B 迁移方案见 `docs/E2B Inngest 集成.md` | `src/inngest/agent.ts` |
| Realtime | client 已就绪（`src/inngest/client.ts` 注释说明 4.14 内置 realtime），**尚未使用** | `src/inngest/client.ts` |
| 前端 | `src/app/page.tsx` 只发事件、轮询式看 toast，无流式/进度展示 | `src/app/page.tsx` |

## 调研发现

### 1. `createTool`：工具的标准形态（已验证，对照 0.13.2 类型）

工具 = `{ name, description, parameters(Zod), handler }`。关键：**handler 第二个参数带 `step`**（`Tool.Options = { agent, network, step? }`），意味着工具内部可以直接用 Inngest 的 step 原语（`step.run` / `step.waitForEvent` / `step.realtime.publish`），这是 AgentKit 与 Inngest 深度集成的核心。

```ts
import { createTool } from "@inngest/agent-kit";
import { z } from "zod";

const searchDbTool = createTool({
  name: "search_db",
  description: "按关键字搜索用户表，返回匹配的用户。需要了解用户信息时调用。",
  parameters: z.object({
    keyword: z.string().describe("搜索关键字"),
  }),
  // input 已按 Zod 校验并强类型；opts.step 可做持久化/重试/HITL
  handler: async ({ keyword }, { agent, network, step }) => {
    return await step.run("search-db", async () => {
      // 网络/DB 调用包进 step.run：失败自动重试、结果可持久化
      return prisma.user.findMany({ where: { name: { contains: keyword } } });
    });
  },
});
```

官方文档还支持 `lifecycle` hooks（`onStart` 改参数/拦截调用、`onFinish` 改结果/清理）和 MCP 工具透传（`mcp: { server, tool }`）。

### 2. 多步工具：把工具本身实现为 Inngest 函数（官方推荐模式）

> 来源：AgentKit "Multi-steps tools" 官方文档（advanced-patterns）

当一个工具要做"多步且可重试"的复杂操作（如：创建沙箱 → 等就绪 → 跑命令 → 收结果），官方推荐把**工具实现为一个独立的 Inngest 函数**，注册进 serve 的 `functions` 数组；Agent 调用它时走 `step.invoke()` 或事件触发，自动获得重试、并发与限流（concurrency/throttle）。

```mermaid
sequenceDiagram
    participant A as codeAgent
    participant F as Inngest 函数(工具)
    participant S as 外部系统(E2B/DB)
    A->>F: 调用工具(step.invoke)
    F->>S: step.run 原子步骤(可重试)
    F-->>A: 结构化结果
    Note over F: 失败自动重试 / 并发限流 / 状态持久化
```

**对本项目的意义**：当前 `helloWorld` 函数里"创建沙箱 → 跑 agent → 取 URL"是一整个函数；把"跑 sandbox 命令"拆成独立工具函数后，沙箱生命周期、重试、超时都可单独管理，且该工具可被多个 Agent 复用。

### 3. HITL：危险操作先问人（`step.waitForEvent` + 前端审批按钮）

> 来源：AgentKit "Human in the Loop" 官方文档 + Inngest AI patterns

官方模式：工具 handler 里 `step.waitForEvent("approval", { timeout: "24h" })` 挂起函数，前端用 `@inngest/use-agent` 的 `approveToolCall` / `denyToolCall` 决策后放行或中止。

```ts
// 工具内挂起等待人工审批
handler: async ({ path, content }, { step }) => {
  const approval = await step.waitForEvent("app/tool.approval", {
    timeout: "24h",
    match: (e) => e.data.toolCallId === "write-file",
  });
  if (!approval || approval.data.decision === "deny") {
    return { ok: false, error: "User denied write permission" };
  }
  await step.run("do-write", () => writeFile(path, content));
  return { ok: true };
},
```

### 4. Realtime：把"过程"推给前端（官方 `useAgent` hook + `inngest.realtime`）

> 来源：Inngest Realtime 文档 + AgentKit streaming/overview + Inngest blog "useAgent"

- 后端：`step.realtime.publish({ channel, topic, data })` 推送进度（注意用 `step.realtime` 而非 `inngest.realtime`，避免重试时重复推送）。
- 前端：`@inngest/use-agent` 的 `useAgent()` 消费结构化流事件（`RunStartedEvent` / `ToolCallMessage` / `StepStartedEvent` / `TextDeltaEvent` 等），一行代码把 Agent 生命周期、工具调用、token 流接到 UI，无需自己拼 WebSocket。

项目已装 `@inngest/use-agent@0.4.0`，但 `src/app/page.tsx` 尚未使用 —— 这是"体验升级"的主要抓手。

### 5. 工具设计最佳实践（综合官方文档与项目现状）

| 实践 | 说明 | 本项目现状 |
| --- | --- | --- |
| 错误作为结果返回 | 工具失败返回结构化 `{ ok:false, error }` 而非抛异常，模型可据此调整策略重试 | ✅ 已做到 |
| description 写清"何时用" | 模型靠 description 决定是否调用，要写"Call this whenever…" | ⚠️ 可加强 |
| 副作用包 `step.run` | 不可重入的副作用（写文件、发邮件）不重试会导致重复执行；`step.run` 保证幂等/持久化 | ⚠️ 工具内未用 step |
| 危险操作加 HITL | 写文件/部署/付费操作前 `step.waitForEvent` 审批 | ❌ 未做 |
| 进度实时推送 | 工具开始/结束时 `step.realtime.publish` | ❌ 未做 |
| 不传不可序列化对象 | Sandbox 实例等不能进出 step/事件，只传 `sandboxId` 再 `Sandbox.connect` | ✅ `utils.ts` 已按此模式 |

## 与本项目的集成/影响

1. **`src/inngest/agent.ts` 的 4 个工具**：保留现有"错误即结果"形态，把每个工具的**执行体**用 `step.run` 包裹（handler 的 `opts.step` 已可用），获得重试与持久化。
2. **E2B 迁移协同**：宿主机工具迁入沙箱后，工具数量不变、接口不变，只是 handler 实现从 `exec`/`fs` 换成沙箱 API（见 `docs/E2B Inngest 集成.md`）——本指南的 HITL/Realtime 改造可与之一并做。
3. **HITL**：`write_file`（或未来的沙箱写文件）是最合适的审批点；前端接入 `useAgent` 后可渲染"待审批"按钮。
4. **Realtime**：`processCodeTask` 里在 `run-code-agent` 前后 publish 进度，前端订阅 `app/code.task:<id>` 展示"工具调用过程"。
5. **多步工具**：把"沙箱操作"拆成独立 Inngest 函数工具后注册进 `src/app/api/inngest/route.ts` 的 `functions` 数组（现在只有 `helloWorld`、`processCodeTask`）。

## 推荐方案与取舍

| 方案 | 适用场景 | 优势 | 代价/风险 | 对本项目建议 |
| --- | --- | --- | --- | --- |
| A. 工具内用 `step.run` 包裹（轻量） | 工具少、单步为主 | 改动小，立刻获得重试/持久化 | 多步复杂工具仍难管理 | **第一步先做**，5 分钟内落地 |
| B. 多步工具 = 独立 Inngest 函数 | 工具逻辑复杂、需并发/限流/复用 | 官方推荐，能力最强 | 样板代码多、调试链路长 | 第二步，优先用于"E2B 沙箱执行" |
| C. HITL 审批（`waitForEvent`） | 写文件/部署等不可逆操作 | 安全性、用户信任感提升 | 需要前端配合、超时处理 | 第三步，`write_file` 先接 |
| D. Realtime + `useAgent` 前端 | 需要实时进度/流式展示 | 体验质变（"看见过程"） | 前端改造量中等 | 第四步，与 HITL 一起做 |

**推荐路线**：A → B → (C + D 一起)。A、B 是后端能力，C、D 是体验层；先有可重试的工具，再谈审批与流式。

## 落地步骤

1. **工具内加 `step.run`**（方案 A）：
   - `src/inngest/agent.ts`：把 `run_command`、`write_file` 的 handler 执行体包进 `step.run("run-command", ...)` / `step.run("write-file", ...)`（`read_file`/`list_files` 为只读，可先不包）。
2. **抽多步工具**（方案 B）：
   - 新建 `src/inngest/tools/`，把"在 E2B 沙箱里跑命令并取产物"实现为 Inngest 函数工具；`route.ts` 的 `functions` 数组追加该工具。
3. **HITL**（方案 C）：
   - `write_file` handler 内 `step.waitForEvent("app/tool.approval", { timeout: "24h", match })`；前端补审批 UI。
4. **Realtime**（方案 D）：
   - `processCodeTask` 用 `step.realtime.publish` 推送 `agent.started` / `tool.call` / `agent.completed`；
   - `src/app/page.tsx` 接入 `@inngest/use-agent` 的 `useAgent()` 订阅并渲染。
5. **验证**：`make dev-all` 起服务，Inngest Dev Server UI（`http://localhost:8288`）观察函数重试与事件流；前端验证审批与进度展示。

## 风险、限制与待确认项

- **待验证**：`@inngest/use-agent` 0.4.0 与 agent-kit 0.13.2 的 `useAgent()` 事件订阅写法以本地包 README/类型为准（本文按官方 streaming 文档描述，未在本项目跑通）。
- **待验证**：`step.waitForEvent` 的 `match` 字段与 HITL 工具 `toolCallId` 的关联方式，按官方 HITL 文档示例核对。
- **DeepSeek 限制**：V4 思考模式不支持 `tool_choice`，默认 LLM 路由不可用 —— 现有自定义 router 方案必须保留（`agent.ts` 注释已注明）。
- **副作用幂等**：`step.run` 包裹的是可重试步骤，若步骤内有非幂等副作用（如创建沙箱），需保证重试安全（E2B 建议只传 `sandboxId`，创建放独立步骤）。
- **宿主机工具安全**：A/B 方案仍以宿主机执行为主，落地前建议先完成 E2B 沙箱迁移（见 `docs/E2B Inngest 集成.md`）。
- **版本对齐**：`@inngest/agent-kit` 与 `@inngest/ai` 版本必须对齐（agent.ts 注释已注明 0.1.6），升级前查两者 changelog。

## 参考资料

1. Inngest — AgentKit 官方文档（Tools / createTool / Multi-steps tools / Human in the Loop / Streaming）：<https://agentkit.inngest.com> （访问日期 2026-08-05；API 形态已与本地 node_modules/@inngest/agent-kit@0.13.2 类型核对）
2. Inngest — Realtime 文档（channel/topic、`step.realtime.publish`、HITL 双向工作流）：<https://www.inngest.com/docs/features/realtime> （访问日期 2026-08-05）
3. Inngest — AI patterns: Human-in-the-Loop（`step.waitForEvent` 审批/中止模式）：<https://www.inngest.com/docs/ai-patterns/human-in-the-loop> （访问日期 2026-08-05）
4. Inngest 官方博客 — "Introducing useAgent: One Hook to Stream Durable AI Workflows to the Frontend"（2025-09-24）：<https://www.inngest.com/blog/agentkit-useagent-realtime-hook> （访问日期 2026-08-05）
5. 本项目代码与文档：`src/inngest/agent.ts`、`src/inngest/functions.ts`、`src/inngest/client.ts`、`src/app/page.tsx`、`docs/E2B Inngest 集成.md`（访问日期 2026-08-05）
