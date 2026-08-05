# E2B × Inngest 集成指南

> 调研日期：2026-08-05 ｜适用项目：Sparksite（Next.js 16.2.12 + Inngest 4.14.0 + @inngest/agent-kit 0.13.2 + e2b SDK 2.38.0 + DeepSeek）｜结论状态：**部分待验证**（官方模式已实测确认，本项目的落地方案 A 为设计建议，待编码验证）

## 一句话结论

**Inngest 与 E2B 的官方结合方式是"分层"的**：E2B 提供沙箱执行环境（AgentKit 的工具把 terminal/文件操作指向沙箱），Inngest 负责**函数编排层**（`step.run` 持久化执行、失败重试、超时与沙箱生命周期清理）。官方已有两个可直接参考的示例（`e2b-coding-agent`、`e2b-durable-endpoints-chatgpt-containers`）。本项目要做的事：把 `src/inngest/agent.ts` 里 4 个**宿主机工具**换成沙箱版，并在 Inngest 函数里管理 `Sandbox.create() → run → finally kill()`。

```mermaid
flowchart LR
    U[用户请求] --> E[app/code.task 事件]
    E --> F[Inngest 函数 processCodeTask]
    F --> S1[step.run: run-code-agent]
    S1 --> A[codeAgent 工具循环]
    A -->|terminal 等工具| S[E2B 沙箱<br/>sparksite-nextjs-test-2]
    S -->|stdout/文件/产物| A
    A --> R[AgentResult]
    S1 --> R
    F --> K[finally: sandbox.kill]
    K -.->|防泄漏| S
```

## 背景与问题范围

- **问题**：`codeAgent` 目前的 `run_command`/`read_file`/`write_file`/`list_files` 都在**宿主机**执行（`src/inngest/agent.ts` 用 `exec`/`fs/promises`），不可信代码有逃逸风险。目标是让 agent 的代码执行迁入 E2B 沙箱，同时保留 Inngest 的持久化、重试、HITL 能力。
- **范围**：① Inngest 函数如何编排 E2B 沙箱（生命周期/超时/重试）；② AgentKit 工具如何读写沙箱；③ 沙箱内部如何向 Inngest 发事件（进度、HITL 审批）；④ 两个官方示例的模式对比与选型。
- **前提**：模板 `sparksite-nextjs-test-2`（Next 16 + Bun + shadcn）已构建并发布为 Public；沙箱内 `next dev` 已在快照中运行（详见 `docs/e2b Templates 配置.md`）。

## 当前项目现状

| 层 | 现状 | 文件 |
| --- | --- | --- |
| Inngest 函数 | `processCodeTask` 已用 `step.run("run-code-agent")` 包裹 `codeAgent.run(task)` | `src/inngest/agent.ts` |
| Agent 工具 | 4 个工具全部在宿主机执行（`exec`、`fs/promises`） | `src/inngest/agent.ts` |
| E2B SDK | `e2b@2.38.0` 已安装，`Sandbox.create` 等已验证 | `node_modules/e2b` |
| E2B 凭证 | **`.env` 缺 `E2B_API_KEY`**（Node SDK 使用前必须补；CLI 已登录不受影响） | `.env` |
| 模板 | `sparksite-nextjs-test-2` 已构建、已发布（Public） | — |
| 现有约定 | Inngest 函数用 `step.run` 包裹 `codeAgent.run()`；模块顶层只声明不执行 | `src/inngest/*` |

## 调研发现

### 1. 官方集成页：AgentKit 用 E2B 沙箱做工具（已验证）

官方文档 "Using AgentKit with E2B"（agentkit.inngest.com/integrations/e2b）定义的标准模式：**每个工具 handler 通过 `getSandbox(network)` 拿沙箱**，沙箱实例存在 `network.state.kv` 里，整个网络共享同一个沙箱：

```ts
// 官方示例 utils.ts 原样（核心模式）
export async function getSandbox(network?: NetworkRun) {
  let sandbox = network?.state.kv.get("sandbox") as Sandbox;
  if (!sandbox) {
    sandbox = await Sandbox.create();   // 懒创建
  }
  await sandbox.setTimeout(5 * 60_000); // 每次续期 5 分钟，防泄漏
  network?.state.kv.set("sandbox", sandbox);
  return sandbox;
}
```

工具 handler 签名是 `({ command }, { network })`，例如 terminal 工具：

```ts
createTool({
  name: "terminal",
  description: "Use the terminal to run commands",
  parameters: z.object({ command: z.string() }),
  handler: async ({ command }, { network }) => {
    const sandbox = await getSandbox(network);
    const result = await sandbox.commands.run(command, {
      onStdout: (d) => { /* 流式收集 */ },
      onStderr: (d) => { /* 流式收集 */ },
    });
    return result.stdout;
  },
})
```

**注意**：官方示例用的是旧包 `@e2b/code-interpreter`，本项目是 `e2b` 2.38.0（新统一 SDK）。差异见第 4 节。

### 2. 官方示例 A：`e2b-coding-agent`（已验证源码）

[inngest/agent-kit/examples/e2b-coding-agent](https://github.com/inngest/agent-kit/tree/main/examples/e2b-coding-agent)（`src/index.ts` + `src/utils.ts`）：

- 工具集：`terminal`（`sandbox.commands.run`）、`createOrUpdateFiles`（`sandbox.files.write`）、`readFiles`（`sandbox.files.read`）、`runCode`。
- `lifecycle.onResponse` 把 `<task_summary>` 存进 `network.state.kv`，网络 `defaultRouter` 检测到 summary 即停。
- 任务完成后：在沙箱内 `tar` 打包 → `sandbox.files.read(..., { format: "blob" })` 下载 → **`sandbox.kill()`**。
- 局限：它是**独立脚本**（`main()` 里 `network.run()`），**没有接 Inngest 函数**——持久化/重试层要自己补（正是本项目已有 `step.run` 的部分）。

### 3. 官方示例 B：持久化沙箱 + Durable Endpoints（已验证 README）

[inngest/e2b-durable-endpoints-chatgpt-containers](https://github.com/inngest/e2b-durable-endpoints-chatgpt-containers)（"ChatGPT Containers" 复刻）：

- **同一个 E2B 沙箱跨多轮对话存活 30 分钟**（变量、数据在轮次间保留），配 `step.run()` 包裹每次 LLM 调用与代码执行；失败从最后一个 checkpoint 重放。
- 结构：`src/inngest/execute-code.ts`（E2B 代码执行封装）+ `mcp-client.ts`（沙箱创建）+ event-store（进度事件轮询）。
- 意义：**沙箱生命周期不一定要每任务一个**——需要"状态延续"的场景（数据探索、多轮修改）用长存沙箱 + timeout 续期。

### 4. SDK 实测结论（node_modules/e2b 2.38.0）

| API | 是否可用 | 备注 |
| --- | --- | --- |
| `Sandbox.create(template, { apiKey, timeoutMs })` | ✅ | 模板名即 `sparksite-nextjs-test-2` |
| `sandbox.commands.run(cmd, { onStdout, onStderr, timeoutMs })` | ✅ | `CommandStartOpts` 含流式回调（d.ts L5561/5565） |
| `sandbox.files.write/read/list` | ✅ | `read(..., { format: "blob" })` 可下载 |
| `sandbox.setTimeout(ms)` | ✅ | 续期/缩短沙箱 TTL（d.ts L9803） |
| `sandbox.downloadUrl(path)` | ✅ | 签名短时 URL（详见 Manim HITL 文档） |
| `sandbox.getHost(port)` | ✅ | 公网 host（预览页面用） |
| `sandbox.runCode(code)` | ❌ **不存在** | 官方示例的旧 API；新 SDK 用 `commands.run("python3 ...")` |

### 5. 沙箱 → Inngest 发事件（回调通道）

Inngest 4.x 在**非函数代码**里发事件用 `inngest.send()`，读取的环境变量（本机 `node_modules/inngest` 实测）：`INNGEST_EVENT_KEY`、`INNGEST_EVENT_API_BASE_URL`、`INNGEST_DEVSERVER_URL`。两条路：

1. **沙箱内装 `inngest` SDK**：配 `INNGEST_EVENT_KEY`（生产默认 `https://inn.gs/e/<key>`），`inngest.send({ name: "app/code.progress", data: {...} })`。
2. **纯 REST**（沙箱内 `curl` 即可，无需装 SDK）：`POST https://inn.gs/e/<event-key>`，body 为事件 JSON。

**关键限制**：沙箱的网络是独立公网出口，**访问不到你本地的 Inngest dev server**（`localhost:8288` 不通）。开发期要让沙箱回调，需要公网可达的 dev URL（tunnel）或直接用生产 event key（**待验证**：本项目 dev 模式下沙箱回调用哪条路）。

## 与本项目的集成/影响

- `src/inngest/agent.ts` 的 4 个宿主机工具是**唯一的侵入点**：handler 从 `exec`/`fs/promises` 换成 `sandbox.commands.run`/`sandbox.files.*`。
- `processCodeTask` 的 `step.run` 结构**保持不变**（符合项目约定），只在外面包一层沙箱生命周期。
- 需要新增 `.env`：`E2B_API_KEY`（必填）与 `E2B_TEMPLATE=sparksite-nextjs-test-2`（可选，建议）。
- **模板注意**：沙箱快照里已跑着 `next dev`（模板构建时启动的），agent 在沙箱里改文件后 `next dev` 会热更新；预览端口用 `sandbox.getHost(3000)`。

## 推荐方案与取舍

| 方案 | 适用场景 | 优势 | 代价/风险 | 建议 |
| --- | --- | --- | --- | --- |
| **A. 任务级沙箱（工厂注入）** | 每次 `app/code.task` 一个独立任务，无跨轮状态需求 | 生命周期完全由 Inngest 函数控制（create → run → finally kill）；隔离干净；无泄漏 | 每任务冷启动（模板快照已尽量压缩）；跨轮状态不保留 | **首选**，立即落地 |
| **B. 官方 kv 共享沙箱**（`network.state.kv` + `setTimeout` 续期） | 多轮对话、状态延续（数据探索/长对话） | 官方示例现成模式；轮次间变量保留 | 依赖 timeout 回收（不主动 kill）；需 `network` 上下文 | 二期做"聊天式"体验时采用 |
| **C. 沙箱内跑完整 agent**（agent-kit + DeepSeek 都装进沙箱） | 高隔离/多租户、agent 本身要防泄露 | 模型调用、工具、文件全在沙箱内 | 复杂度最高；Inngest 只能做触发/回调；构建模板更重 | 暂不推荐，等 A/B 跑通再评估 |

```mermaid
sequenceDiagram
    participant U as 用户/API
    participant I as Inngest (processCodeTask)
    participant A as codeAgent (step.run)
    participant S as E2B 沙箱
    U->>I: app/code.task
    I->>S: Sandbox.create("sparksite-nextjs-test-2")
    I->>A: step.run → codeAgent.run(task)
    loop 工具循环
        A->>S: terminal / write_file / read_file
        S-->>A: stdout / 文件内容
    end
    A-->>I: AgentResult(output)
    I->>S: finally: sandbox.kill()
    I-->>U: { id, output }
```

## 落地步骤

### 1. 补环境变量（`.env`）

```dotenv
E2B_API_KEY=e2b_***          # 必填，e2b.dev 控制台获取（CLI 已登录，但 Node SDK 需要 key）
E2B_TEMPLATE=sparksite-nextjs-test-2   # 可选，默认模板名
```

### 2. 新建 `src/inngest/e2b.ts`：沙箱工具工厂（模块顶层只声明）

```ts
import { Sandbox } from "e2b";
import { createTool } from "@inngest/agent-kit";
import { z } from "zod";

// 工厂：把 4 个宿主机工具换成沙箱版（闭包注入 sandbox，不依赖 network 上下文）
// 注：新 e2b SDK 没有 runCode，统一用 commands.run("python3 ...") 执行代码
export function createSandboxTools(sandbox: Sandbox) {
  return [
    createTool({
      name: "run_command",
      description: "Execute a shell command inside the E2B sandbox.",
      parameters: z.object({ command: z.string() }),
      handler: async ({ command }) => {
        const r = await sandbox.commands.run(command, { timeoutMs: 60_000 });
        return { exitCode: r.exitCode, stdout: r.stdout, stderr: r.stderr };
      },
    }),
    createTool({
      name: "read_file",
      description: "Read a file inside the sandbox (UTF-8).",
      parameters: z.object({ path: z.string() }),
      handler: async ({ path }) => {
        try {
          return { ok: true, content: await sandbox.files.read(path, "utf-8") };
        } catch (e) {
          return { ok: false, error: String(e) };
        }
      },
    }),
    createTool({
      name: "write_file",
      description: "Create or overwrite a file inside the sandbox.",
      parameters: z.object({ path: z.string(), content: z.string() }),
      handler: async ({ path, content }) => {
        await sandbox.files.write(path, content);
        return { ok: true };
      },
    }),
    createTool({
      name: "list_files",
      description: "List entries in a directory inside the sandbox.",
      parameters: z.object({ path: z.string().optional() }),
      handler: async ({ path }) => {
        const entries = await sandbox.files.list(path ?? "/home/user");
        return { ok: true, entries: entries.map((e) => `${e.isDirectory ? "dir " : "file"} ${e.name}`) };
      },
    }),
  ];
}
```

### 3. 改造 `src/inngest/agent.ts`：函数内管理沙箱生命周期

```ts
export const processCodeTask = inngest.createFunction(
  { id: "process-code-task", triggers: [{ event: "app/code.task" }] },
  async ({ event, step }) => {
    const sandbox = await step.run("create-sandbox", () =>
      Sandbox.create(process.env.E2B_TEMPLATE ?? "sparksite-nextjs-test-2", {
        timeoutMs: 5 * 60_000,   // 沙箱级 TTL 防泄漏
      }),
    );

    try {
      const agent = createSandboxCodeAgent(sandbox); // 工厂：createAgent({ tools: createSandboxTools(sandbox) })
      const { output } = await step.run("run-code-agent", () =>
        agent.run(event.data.task),
      );
      return { id: event.data.id ?? null, output: extractText(output) };
    } finally {
      await step.run("kill-sandbox", () => sandbox.kill()); // 双保险：TTL + 显式 kill
    }
  },
);
```

> 注：`createSandboxCodeAgent` 与现有 `codeAgent` 同构（system prompt / deepseek 模型不变），只是 tools 换成工厂产物；DeepSeek 模型与路由逻辑原样保留。

### 4.（可选）沙箱内发事件：进度/HITL 回调

沙箱内（agent 的 `run_command` 里执行）：

```bash
curl -fsS -X POST https://inn.gs/e/<EVENT_KEY> \
  -H 'Content-Type: application/json' \
  -d '{"name":"app/code.progress","data":{"taskId":"...","stage":"done"}}'
```

宿主侧函数用 `step.waitForEvent("app/code.approval.resolved", { timeout: "5m" })` 挂起等待（模式详见 `docs/E2B Manim HITL 方案.md` 路线 A）。

## 风险、限制与待确认项

| # | 事项 | 状态 |
| --- | --- | --- |
| 1 | **`.env` 缺 `E2B_API_KEY`**，Node SDK 无法创建沙箱 —— 落地前必补 | 待办 |
| 2 | **沙箱 ↔ 本地 Inngest dev server 不通**（沙箱独立公网出口）。dev 期沙箱回调方案（tunnel vs 生产 key）需实测 | **待验证** |
| 3 | 方案 A 的闭包注入不依赖 `network` 上下文，但 agent-kit 0.13.2 的 `agent.run()` 是否传 `network` 给 handler（决定能否直接照搬官方 `getSandbox(network)`）需编码实测 | **待验证** |
| 4 | 新 `e2b` SDK 无 `runCode`，代码执行统一 `commands.run("python3 ...")`（已在 2.38.0 d.ts 确认） | 已验证 |
| 5 | 计费：沙箱按运行秒计费，每次任务一个沙箱；TTL + finally kill 双保险控制成本（Hobby $100 一次性额度） | 已知 |
| 6 | 模板更新后需重新 publish 才会更新公开版本（快照是构建时拍的） | 已知 |

## 参考资料

1. [Using AgentKit with E2B — AgentKit by Inngest 官方文档](https://agentkit.inngest.com/integrations/e2b)，访问于 2026-08-05。工具 handler + `getSandbox` 模式。
2. [e2b-coding-agent 示例 — inngest/agent-kit（GitHub）](https://github.com/inngest/agent-kit/tree/main/examples/e2b-coding-agent)，访问于 2026-08-05。完整源码：`src/index.ts`、`src/utils.ts`、README。
3. [ChatGPT Containers with E2B and Durable Endpoints — inngest（GitHub）](https://github.com/inngest/e2b-durable-endpoints-chatgpt-containers)，访问于 2026-08-05。持久化沙箱 + `step.run` + durable endpoint。
4. [Replicating Cursor's Agent Mode with E2B and AgentKit — E2B 官方博客](https://e2b.dev/blog/replicating-cursors-agent-mode-with-e2b-and-agentkit)，访问于 2026-08-05。
5. [Cursor × AgentKit × E2B — Inngest 官方博客](https://www.inngest.com/blog/cursor-agentkit-e2b)，访问于 2026-08-05。
6. 本机验证：`node_modules/e2b/dist/index.d.ts`（2.38.0：`commands.run` 流式回调、`setTimeout`、无 `runCode`）；`node_modules/inngest` 环境变量（`INNGEST_EVENT_KEY` 等）；模板 `sparksite-nextjs-test-2` 构建/发布记录（见 `docs/e2b Templates 配置.md`）。

**待验证项验证方法**：#2 在 `.env` 补 `E2B_API_KEY` 后跑通方案 A，再在沙箱内 `curl` 本地 tunnel 地址看事件能否到达 dev server；#3 在改造 `agent.ts` 时打印 handler 第二参数即可确认。
