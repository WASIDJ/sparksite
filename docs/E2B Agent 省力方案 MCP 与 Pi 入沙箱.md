# E2B + AgentKit 省力方案：MCP 挂载 & 直接跑 Pi Agent

> 调研日期：2026-08-05 ｜ 适用项目：Sparksite（Next.js 16.2.12 + Inngest 4.14.0 + @inngest/agent-kit 0.13.2 + e2b 2.38.0）｜ 结论状态：**部分待验证**（AgentKit `mcpServers` 支持已对照本地 0.13.2 类型确认；`@e2b/mcp-server` 连接实测待跑通）

## 一句话结论

**可以，而且有两条"省力"路线，都比继续手写 `createTool` 强**：

1. **推荐：把 AgentKit 的 MCP 能力用起来** —— agent-kit 0.13.2 原生支持 `createAgent({ mcpServers })`（本地类型已确认），而 E2B 官方提供了 `@e2b/mcp-server` 和沙箱内 **MCP gateway（200+ 现成工具）**，挂上即可获得 bash / 文件系统 / 网络工具，**不用再手写 `bash`/`read`/`write`/`edit`**。
2. **可行但重：把 pi-agent 直接丢进 E2B 沙箱** —— pi 支持 `-p` 非交互模式 + `--mode json/rpc`，可以在沙箱里 `bunx` 安装并运行；本质是"Agent 里再跑一个 Agent"（子进程级工具），能省掉工具编写，但代价是双重模型调用、密钥管理和运维复杂度。

```mermaid
flowchart LR
    subgraph "方案A: MCP 挂载（推荐）"
        A[Inngest 函数] --> AG[codeAgent<br/>mcpServers 配置]
        AG -->|MCP 协议| MS["@e2b/mcp-server<br/>或 E2B MCP gateway"]
        MS --> S["E2B 沙箱<br/>bash/文件/网络/200+工具"]
    end
    subgraph "方案B: Pi 入沙箱（重）"
        P[pi CLI<br/>-p 非交互模式] -->|子进程| S2[E2B 沙箱]
        P -.->|API Key| M[模型服务]
    end
```

## 背景与问题范围

- **问题**：手写 Agent 工具（`bash`/`read`/`write`/`edit`）重复劳动多——每个工具都要写 Zod schema、错误处理、`step.run` 包裹、黑板更新。用户在问"有没有不用一个个写工具的方式"。
- **两个候选方向**：① 能否直接用现成工具集（MCP）替代手写？② 能否把成熟的编码 Agent（pi）整个搬进 E2B 沙箱当"超级工具"？
- **范围**：AgentKit 的 MCP 支持、E2B 官方 MCP server 与 gateway、pi 的 headless 能力、两者的取舍与落地步骤。

## 当前项目现状

| 项             | 现状                                                                         | 证据                                                            |
| -------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------- |
| 手写工具       | `helloWorld` 里 4 个沙箱工具（bash/read/write/edit），全部手写               | `src/inngest/functions.ts`                                      |
| 工具模式       | 已修复：`step.run` 包裹、结构化返回、黑板合并                                | `src/inngest/functions.ts`                                      |
| agent-kit 版本 | 0.13.2，`createAgent` 支持 `mcpServers?: MCP.Server[]`（**本地类型已确认**） | `node_modules/@inngest/agent-kit/dist/agent-Prh3eG94.d.ts:1279` |
| MCP 客户端     | `@modelcontextprotocol/sdk` 已随 agent-kit 安装                              | `node_modules/@modelcontextprotocol/sdk`                        |
| E2B SDK        | `e2b@2.38.0`，已用于沙箱创建/连接                                            | `package.json`、`src/inngest/utils.ts`                          |
| pi             | 全局安装，支持 `-p`/`--print` 非交互、`--mode json/rpc`、`--api-key`         | `pi --help`（本地实测）                                         |
| 模板           | `sparksite-nextjs-test-2`（Next 16 + Bun + shadcn）                          | `docs/e2b Templates 配置.md`                                    |

## 调研发现

### 1. AgentKit 原生支持 MCP 作为工具（已验证，本地类型确认）

agent-kit 0.13.2 的 `createAgent` 构造函数接受 `mcpServers`，支持 `StreamableHttp` / `SSE` / `WebSocket` / `Stdio` 四种传输：

```ts
// 类型（本地 0.13.2 确认）：
// Agent.Constructor: { name, system?, model?, tools?, mcpServers?: MCP.Server[], ... }
// MCP.Server = { name: string, transport: TransportSSE | TransportWebsocket | TransportStreamableHttp | TransportStdio }
```

官方文档明确：MCP as tools 让 Agent 直接获得**成千上万个预构建工具**（Smithery 注册表 2000+、Docker MCP Catalog 等），无需手写 handler（[AgentKit MCP as tools](https://agentkit.inngest.com/advanced-patterns/mcp)）。

### 2. E2B 官方提供现成 MCP server 与沙箱内 MCP gateway

- **`@e2b/mcp-server`**：官方 MCP 服务器，`npx -y @e2b/mcp-server` 即可运行，给 Agent 一个真实 Linux 沙箱（装包、跑脚本、写文件、联网），完全隔离、会话结束销毁（[@e2b/mcp-server npm](https://registry.npmjs.org/@e2b/mcp-server)、[MCP Catalog](https://mcpcatalog.dev/servers/e2b)）。
- **E2B MCP gateway**：沙箱内运行的内置网关，统一暴露 **200+ 个 MCP 工具**（Browserbase、Exa、Notion、Stripe、GitHub 等），也可挂自定义 MCP（[E2B MCP 文档](https://e2b.dev/docs/mcp)）。
- **两种接入姿势**：从沙箱外通过 `sandbox.getMcpUrl()` 连接沙箱内 MCP（[E2B MCP Quickstart](https://www.e2b.dev/docs/mcp/quickstart)）；或直接用 `@e2b/mcp-server` 作为独立 MCP server 挂到 AgentKit。

### 3. pi 具备 headless 运行能力（已验证，本地实测）

`pi --help` 确认：`-p`/`--print`（非交互处理完即退出）、`--mode json|rpc`（结构化输出）、`--api-key`、`--system-prompt`、`--no-session`。**意味着 pi 可以作为一个"编码子进程"在沙箱里运行**——给它一个任务和 API key，它自己用内置工具（read/bash/edit/write）干活并返回结果。这本质上就是"把整个 pi-agent 当做一个工具"。

### 4. 交叉验证结论

| 结论                        | 来源 1                                                                  | 来源 2                                                        | 状态   |
| --------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------- | ------ |
| agent-kit 支持 MCP as tools | [AgentKit 官方文档](https://agentkit.inngest.com/advanced-patterns/mcp) | 本地 0.13.2 类型 `mcpServers?: MCP.Server[]`                  | 已验证 |
| E2B 官方 MCP server 存在    | [npm @e2b/mcp-server](https://registry.npmjs.org/@e2b/mcp-server)       | [MCP Catalog](https://mcpcatalog.dev/servers/e2b)             | 已验证 |
| E2B MCP gateway 200+ 工具   | [E2B MCP 文档](https://e2b.dev/docs/mcp)                                | [E2B MCP Quickstart](https://www.e2b.dev/docs/mcp/quickstart) | 已验证 |
| pi 可 headless              | `pi --help` 本地实测                                                    | docs/usage.md（非交互模式说明）                               | 已验证 |

## 与本项目的集成/影响

1. **方案 A（推荐）——删掉 4 个手写工具，换成 MCP**：`helloWorld` 的 `codeAgent` 不再手写 `bash`/`read`/`write`/`edit`，改为 `createAgent({ mcpServers: [...] })` 挂 E2B MCP。保留 `step.run` 包裹 Agent 调用的外层（Inngest 持久化/重试不变），工具本身的 zod schema、错误处理、黑板同步全部由 MCP server 接管。
2. **方案 B —— pi 入沙箱**：需要自定义模板（在 `sparksite-nextjs-test-2` 基础上预装 pi + bun）；沙箱内跑 `pi -p --mode json --api-key ...` 完成任务并返回结构化结果。**注意密钥安全**：API key 只能通过环境变量注入，绝不能写进代码或事件数据。
3. **两者并不互斥**：可以用 MCP 提供"轻量工具"（bash/文件），用 pi 提供"重量级编码任务"（多文件重构、跑测试、修 bug），由 router 决定让谁上场。

## 推荐方案与取舍

| 方案                                       | 适用场景                      | 优势                               | 代价/风险                                                     | 对本项目建议                      |
| ------------------------------------------ | ----------------------------- | ---------------------------------- | ------------------------------------------------------------- | --------------------------------- |
| A. MCP 挂载（`@e2b/mcp-server` / gateway） | 需要 bash/文件/网络等通用工具 | 零手写工具、官方维护、工具即插即用 | 工具行为不如自写可控；需验证 MCP 与 Inngest step 持久化的边界 | **首选**，先跑通一个最小 MCP demo |
| B. pi 入沙箱                               | 需要完整编码 Agent 能力       | 复用成熟 Agent、不写工具           | 双重模型成本、密钥管理、进程生命周期复杂、调试困难            | 留作长期目标，先做方案 A 再评估   |
| C. 继续手写工具                            | 工具少且定制化强              | 完全可控、无新依赖                 | 重复劳动、维护成本高                                          | 当前过渡态，不推荐继续扩展        |

**决策原则**：先问"这个能力通用吗？"——通用（bash/文件/网络）用 MCP；专用（业务数据查询）才值得手写。方案 B 是"最后的大招"，不是日常省力手段。

## 落地步骤（方案 A 最小 demo）

1. **确认 key**：`.env` 里已有 `E2B_API_KEY`（此前已配置占位，见 `docs/E2B API Key 配置.md`）。
2. **起一个 E2B MCP server**（本地验证）：

   ```bash
   npx -y @e2b/mcp-server
   ```

3. **在 `helloWorld` 里把 `mcpServers` 传给 codeAgent**（替换手写 tools）：

   ```ts
   const codeAgent = createAgent({
     name: "code-agent",
     system: "你是一个精通 Next.js 的开发者…",
     model: deepseek({ model: "deepseek-v4-flash" }),
     mcpServers: [
       {
         name: "e2b",
         transport: { type: "streamable-http", url: "http://localhost:8765/mcp" }, // 或用 @e2b/mcp-server 的 stdio transport
       },
     ],
     // tools: [...] // 手写工具可逐步移除
   });
   ```

4. **验证**：`make dev-all`，Inngest Dev Server（`http://localhost:8288`）触发 `test/hello.world`，确认 Agent 能通过 MCP 执行命令/读写文件。
5. **（进阶）接 E2B gateway**：用 `sandbox.getMcpUrl()` 让 Agent 连接沙箱内 200+ 工具（参考 [E2B MCP Quickstart](https://www.e2b.dev/docs/mcp/quickstart)）。

> 注：transport 的具体写法以 agent-kit 0.13.2 类型为准（`TransportStreamableHttp` / `TransportStdio`），上面是示意；连接 `@e2b/mcp-server` 若走 stdio，需把 `npx -y @e2b/mcp-server` 作为子进程拉起。

## 风险、限制与待确认项

- **待验证（最重要）**：`@e2b/mcp-server` 与 agent-kit `mcpServers` 的连接实测（stdio vs streamable-http、工具发现是否正常）——文档按官方资料撰写，尚未在本项目跑通。下一步：起 server + 最小 `createAgent({ mcpServers })` 打一次。
- **待确认**：MCP 工具执行与 Inngest `step.run` 持久化/重试的关系——MCP 工具调用在 agent 循环内部发生，外层 `step.run("run-code-agent")` 仍包裹整体；MCP 工具本身的失败重试语义待实测。
- **方案 B 密钥安全**：pi 需要模型 API key（DEEPSEEK_API_KEY），进沙箱后以环境变量注入；key 泄漏面扩大，需评估。**沙箱内执行 `pi` 时，事件数据/工具输出可能包含敏感信息，注意日志脱敏。**
- **成本**：方案 B 双重模型调用（外层 agent + 沙箱内 pi 各自调 LLM），费用与延迟明显上升；方案 A 仅一次模型调用。
- **模板**：方案 B 需要新模板（预装 pi/bun），`sparksite-nextjs-test-2` 需按 `docs/e2b Templates 配置.md` 的方式扩展或新建。
- **pi 与项目工具的边界**：pi 在沙箱内读的是沙箱文件系统，与宿主机 `src/` 完全隔离——这恰好符合"不可信代码不进宿主机"的安全目标（见 `docs/e2b Sandbox.md`）。

## 参考资料

1. Inngest — AgentKit 官方文档《MCP as tools》（mcpServers 配置、传输方式、Smithery 注册表）：<https://agentkit.inngest.com/advanced-patterns/mcp> （访问日期 2026-08-05；已与本地 agent-kit@0.13.2 类型交叉核对）
2. E2B — 官方 MCP 文档（gateway 200+ 工具、沙箱内外连接方式）：<https://e2b.dev/docs/mcp> （访问日期 2026-08-05）
3. E2B — MCP Quickstart（`sandbox.getMcpUrl()` 接入示例）：<https://www.e2b.dev/docs/mcp/quickstart> （访问日期 2026-08-05）
4. npm — `@e2b/mcp-server`（官方 MCP server，`npx -y` 启动，Claude Desktop 配置示例）：<https://registry.npmjs.org/@e2b/mcp-server> （访问日期 2026-08-05）
5. MCP Catalog — E2B Code Interpreter MCP Server（工具能力概述）：<https://mcpcatalog.dev/servers/e2b> （访问日期 2026-08-05）
6. pi 本地文档与 `pi --help`（headless 模式 `-p`、`--mode json/rpc`、`--api-key` 实测）：`/Users/ryou/.bun/install/global/node_modules/@earendil-works/pi-coding-agent/docs/usage.md` （访问日期 2026-08-05）
7. 本项目代码与文档：`src/inngest/functions.ts`、`src/inngest/utils.ts`、`docs/E2B API Key 配置.md`、`docs/e2b Sandbox.md`、`docs/e2b Templates 配置.md`、`docs/Inngest Agent Tools 集成指南.md`（访问日期 2026-08-05）
