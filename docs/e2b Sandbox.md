# 在 Sparksite 项目中接入 E2B Sandbox

> 调研日期：2026-08-04 ｜适用项目：Sparksite（Next.js 16、Inngest、Agent Kit、Prisma/PostgreSQL）｜结论状态：已验证；具体套餐配额待按账户确认

## 一句话结论

本项目应将 E2B 用作 **Agent/用户触发代码的远程执行边界**，而不是替代本地 `docker-compose.yml` 中的 PostgreSQL。当前 [`src/inngest/agent.ts`](../src/inngest/agent.ts) 使用 `child_process.exec` 在应用宿主机直接执行 Agent 给出的命令，并允许其读写本地文件；在面向不可信任务前，应把**命令、文件和工作区**一并迁至每任务一个 E2B Sandbox，并在任务结束时显式销毁。

```mermaid
flowchart LR
  U[用户 / Agent 任务] --> A[Next.js / Inngest]
  A --> G[鉴权、限流、任务策略]
  G -->|创建 + 受控输入| S[E2B Sandbox\n独立工作区]
  S -->|命令、测试、产物| R[受控日志与结果]
  R --> A
  A -->|最终结果| U
  A -->|finally: kill| S

  D[Docker Compose\n本地 PostgreSQL] -. 开发依赖，不执行 Agent .-> A
```

## 当前项目现状与影响

| 项目证据                                                       | 事实                                                                                                                                               | 接入含义                                                                                                                      |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| [`README.md`](../README.md)                                    | 项目目标已列出 E2B、Agent memory、Agent tools。                                                                                                    | E2B 符合产品方向，但当前只是规划。                                                                                            |
| [`package.json`](../package.json) 与 [`bun.lock`](../bun.lock) | 已通过 `bun add e2b` 安装 **JS SDK `e2b@2.38.0`**（npm 包，见下方“本地 CLI 安装记录”之前的说明）。                                | 通用 `e2b` SDK 已就绪；它与 brew 安装的 E2B CLI 是不同组件，版本号不通用。                                                      |
| [`src/inngest/agent.ts`](../src/inngest/agent.ts)              | `run_command` 调用 `execAsync(command, { cwd: process.cwd(), timeout: 60_000 })`；`read_file`、`write_file`、`list_files` 也直接访问应用文件系统。 | 只把 `run_command` 换成 E2B 不够：其余三个工具仍会泄露或修改宿主机文件。应迁移为 Sandbox 文件 API，或在第一阶段禁用写入能力。 |
| [`docker-compose.yml`](../docker-compose.yml)                  | 仅运行本地 `postgres:17-alpine` 与命名卷。                                                                                                         | 继续用于可信的本地开发数据库；不需要也不应迁移到 E2B。                                                                        |

> **事实与建议的边界**：表中的代码与依赖状态来自当前仓库。下文的架构、目录、超时与安全策略是建议，落地前应按账户限额、任务类型和部署环境复核。

## 为什么选择通用 `e2b` SDK

E2B 的 JavaScript SDK 可创建 Sandbox、运行终端命令、读写文件、连接已有实例及终止实例；官方 SDK README 使用 `npm i e2b`，并以 `Sandbox.create()` 与 `sandbox.commands.run()` 为基本流程。[官方 Commands 文档](https://e2b.dev/docs/commands)也将 `commands.run()` 作为运行终端命令的入口。

| 选择                    | 适用场景                                                | 本项目建议                                                      |
| ----------------------- | ------------------------------------------------------- | --------------------------------------------------------------- |
| `e2b`                   | 自定义 shell、文件系统、Git、测试、模板和 Web 服务。    | **选择此项。**当前 Code Agent 需要命令与文件工具。              |
| `@e2b/code-interpreter` | 主要目标是执行 Python 片段并获取图表/文本等解释器结果。 | 不作为 Agent 工作区的主 SDK；可在以后为纯数据分析功能单独评估。 |

## 本地 CLI 安装记录（brew，与 npm SDK 区分）

> 安装日期：2026-08-05 ｜ 方式：`brew install e2b` ｜ 用途：E2B **CLI**（模板构建/推送、沙箱管理），**不是** Node 代码里用的 JS SDK

| 组件 | 包 | 版本 | 安装位置 | 用途 |
| --- | --- | --- | --- | --- |
| **JS SDK** | npm `e2b`（`bun add e2b`） | 2.38.0 | 项目 `node_modules`（`bun.lock` 记录） | `Sandbox.create()` / `commands.run()` / `files.*` 等，Agent 代码里 import 的就是它 |
| **CLI** | Homebrew `e2b` | 2.16.0 | `/opt/homebrew/bin/e2b` → `../Cellar/e2b/2.16.0/bin/e2b` | `e2b auth login`、`e2b template create`、`e2b sandbox` 等命令行操作 |

两个组件版本号不同步（SDK 2.38.0 vs CLI 2.16.0），`e2b --version` 返回 CLI 版本。CLI 命令概览（`e2b --help`）：

```text
Usage: e2b [options] [command]
Create sandbox templates from Dockerfiles by running e2b template create then
use our SDKs to create sandboxes from these templates.

Commands:
  auth            authentication commands
  template|tpl    manage sandbox templates
  sandbox|sbx     work with sandboxes
```

### brew 安装明细

- 安装路径：`/opt/homebrew/Cellar/e2b/2.16.0`（6,042 个文件，43.0MB，`arm64` 通用 bottle `e2b--2.16.0.all.bottle.tar.gz`）
- 随带升级的依赖（5 个）：`ada-url 4.0.0`、`libnghttp3 1.18.0`、`libngtcp2 1.25.0`、`sqlite 3.53.4`、`node 26.5.0_1`（CLI 本体是 Node 打包的可执行文件，因此引入 Node 依赖）
- Homebrew 提示：Single Executable Application 与 Temporal 支持在共享 libnode/ICU 下被禁用（对使用 CLI 无影响）

### 使用场景

- 用 `e2b auth login` 登录，本地管理 API Key/账户。
- 用 `e2b template create` 从 Dockerfile 构建 Template（对应下文第 4 步“用 Template 固化运行环境”），`e2b template push` 上传到账户。
- 用 `e2b sandbox` 查看/调试运行中的沙箱。

## 接入总览

```mermaid
sequenceDiagram
  participant UI as "前端 / 调用方"
  participant API as "Next.js 服务端"
  participant Job as "Inngest step.run"
  participant E2B as "E2B API"
  participant TaskBox as "Task Sandbox"  <!-- 将 Box 改为 TaskBox -->

  UI->>API: 创建代码任务
  API->>API: 鉴权、校验任务规格、写入任务记录
  API->>Job: 发送事件
  Job->>E2B: Sandbox.create(template, 策略)
  E2B-->>Job: sandboxId
  Job->>TaskBox: 写入受控工作区和任务文件  <!-- 箭头指向新的 ID -->
  Job->>TaskBox: commands.run(固定执行器)
  TaskBox-->>Job: stdout / stderr / 产物
  Job->>Job: 过滤结果、持久化状态
  Job->>E2B: kill(sandboxId)
  Job-->>API: 任务结果
  API-->>UI: 已脱敏、已授权的输出
```

## 第 1 步：安装 SDK 与配置密钥

本仓库使用 Bun（存在 `bun.lock`），计划实施时执行：

```bash
bun add e2b
```

在本地根目录 `.env.local` 或部署平台的服务端 Secret 中设置：

```dotenv
# 不要使用 NEXT_PUBLIC_ 前缀，也不要提交真实值
E2B_API_KEY=e2b_***
# 自定义模板准备好后再设置；未设置时使用 SDK 默认 base 模板
# E2B_TEMPLATE=sparksite-agent-v1
```

Next.js 会将非 `NEXT_PUBLIC_` 环境变量仅提供给 Node.js 环境；使用 `NEXT_PUBLIC_` 前缀会在构建期内联到浏览器包。因此 `E2B_API_KEY` 只能在服务端模块、Route Handler、Server Action 或 Inngest worker 中读取，绝不能传给客户端。[Next.js 环境变量指南](https://nextjs.org/docs/app/guides/environment-variables)

### 建议的服务端封装

新增 `src/lib/e2b.ts`，把密钥、模板和默认安全策略集中管理；不要在 React Client Component 中导入它。

```ts
import "server-only"
import { Sandbox } from "e2b"

const timeoutMs = 5 * 60 * 1_000

function getE2BConfig() {
  const apiKey = process.env.E2B_API_KEY
  if (!apiKey) throw new Error("E2B_API_KEY is not configured")

  return {
    apiKey,
    template: process.env.E2B_TEMPLATE ?? "base",
  }
}

export async function createTaskSandbox() {
  const { apiKey, template } = getE2BConfig()

  return Sandbox.create(template, {
    apiKey,
    timeoutMs,
    // 对无需下载依赖的任务默认禁网；按任务策略显式放开。
    allowInternetAccess: false,
    lifecycle: { onTimeout: "kill" },
  })
}
```

这是**服务端边界封装示例**，尚未写入项目源码。安装的 SDK 版本可能演进；实施时用 TypeScript 类型检查确认 `Sandbox.create` 的选项。官方参考确认 `Sandbox.create()` 可使用默认模板或指定模板、`Sandbox.connect(id)` 可重连/恢复已暂停实例、`kill()` 用于终止 Sandbox。[Sandbox API Reference](https://e2b.dev/docs/sdk-reference/js-sdk/latest/sandbox)

## 第 2 步：先做一次最小连通性验证

在不改 Agent 行为前，可写一个仅在本地/受控环境运行的脚本，确认 API Key、SDK 与账户权限：

```ts
import { Sandbox } from "e2b"

const sandbox = await Sandbox.create({
  timeoutMs: 60_000,
  allowInternetAccess: false,
})

try {
  const result = await sandbox.commands.run('printf "e2b-ok\\n"', {
    timeoutMs: 10_000,
  })
  console.log(result.stdout)
} finally {
  await sandbox.kill()
}
```

验收标准：输出 `e2b-ok`，无遗留运行中 Sandbox，且 API Key 不出现在终端日志、源码或 Git diff 中。命令 API 的 stdout/stderr、命令超时与流式输出等细节应以当前 [Commands 文档](https://e2b.dev/docs/commands) 为准。

## 第 3 步：迁移 Code Agent 的执行边界

### 不要做的迁移

以下改动**不安全且不完整**：只把 `execAsync(command)` 改为 `sandbox.commands.run(command)`，同时保留本地 `read_file`、`write_file`、`list_files`。这样模型仍可读取应用的 `.env`、源码、部署文件等；而任意字符串命令即使在 Sandbox 内也可能下载恶意内容、消耗资源或读取被错误上传的凭证。

### 推荐的工具边界

| 当前工具      | 推荐迁移目标             | 第一阶段限制                                                                                            |
| ------------- | ------------------------ | ------------------------------------------------------------------------------------------------------- |
| `run_command` | `sandbox.commands.run()` | 不接受任意 shell 字符串；接收结构化的允许操作（如 `lint`、`test`、`inspect`）并由服务端映射为固定命令。 |
| `read_file`   | `sandbox.files.read()`   | 只允许任务工作区，例如 `/home/user/workspace/`。                                                        |
| `write_file`  | `sandbox.files.write()`  | 只允许任务工作区；禁止绝对宿主机路径、`..` 路径穿越及敏感扩展名。                                       |
| `list_files`  | `sandbox.files.list()`   | 只列工作区并设置深度、条目数和响应大小上限。                                                            |

推荐任务目录布局：

```text
/home/user/workspace/
├── input/          # 服务端写入的任务数据
├── repo/           # 允许 Agent 处理的代码副本
├── output/         # 仅从这里提取产物
└── task.json       # 结构化任务规格，不含生产密钥
```

生产执行器应采用“**结构化任务 → 服务端策略校验 → 固定命令**”而不是拼接模型字符串。例如 `task.json` 的 `operation: "lint"` 由代码映射为预定义的 `bun run lint`；若未来必须执行自由代码，也要把代码作为文件写入工作区，并在 Template 中以受限用户、受限网络与受限时长执行。

### 与 Inngest 的衔接

E2B 的创建、执行、取回结果应放在现有 `processCodeTask` 的 `step.run` 中，原因是当前注释已明确该步骤可重试且结果被 Inngest 持久化。但必须额外处理两点：

1. **清理**：在 `finally` 调用 `sandbox.kill()`；`kill` 失败应记录 sandbox ID 并交给定时清理任务重试。
2. **重试幂等**：步骤可能在 Sandbox 已创建后失败/重试。将任务 ID 写入 Sandbox metadata 或持久化 `sandboxId`，重试时先检查/连接旧实例，避免同一任务产生多个遗留 Sandbox。

E2B 支持通过 `Sandbox.connect(sandboxId)` 连接既有实例；若实例已暂停，连接会自动恢复。一次性后台任务仍应以 kill 为默认策略，而不是将 pause 当作免费缓存。[Sandbox 生命周期](https://e2b.dev/docs/sandbox)与[持久化说明](https://e2b.dev/docs/sandbox/persistence)

## 第 4 步：用 Template 固化运行环境

默认 `base` Sandbox 适合连通性验证，但不适合每次任务临时安装项目依赖。E2B Template 可以定义基础镜像、环境变量、待复制文件、构建命令及启动命令；构建后形成可重复创建的 Sandbox 环境。[Template Quickstart](https://e2b.dev/docs/template/quickstart)。**具体配置步骤（两种方式：Template SDK / CLI + Dockerfile）见 [`docs/e2b Templates 配置.md`](e2b%20Templates%20配置.md)。**

建议的 Template 演进：

1. **`sparksite-agent-v1`**：固定 Node/Bun 与基础命令行工具；不含仓库、`.env`、数据库连接串或用户数据。
2. **`sparksite-agent-v2`**：加入已验证的 lint/test 工具与受限执行器；版本名称或 tag 与任务记录一起保存。
3. **按任务上传输入**：每个任务只上传必要代码副本与 `task.json`，结果只从 `output/` 读取。不要把完整生产工作目录、`.git` 历史或 `node_modules` 无差别复制到 Sandbox。

只有任务确实需要构建/验证 Dockerfile 或 Compose 项目时，才创建专用 Docker-in-E2B Template；普通 TypeScript 检查不应嵌套 Docker，因为启动时间、内存消耗与攻击面都会增加。

## 安全、成本与网络策略

| 领域       | 默认策略                                                                                | 原因与验证方式                                                                                                                                                                               |
| ---------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API Key    | 服务端 Secret；不使用 `NEXT_PUBLIC_`；日志脱敏。                                        | 避免客户端和构建产物泄漏。                                                                                                                                                                   |
| 网络       | 默认 `allowInternetAccess: false`；仅对“安装依赖/访问明确 API”的任务按 allowlist 开放。 | E2B Sandbox 默认允许出站互联网访问；可关闭或以 allow/deny 规则细化。验证时应检查应用层响应，因为被阻断 TCP 连接可能表面成功。[Internet access](https://e2b.dev/docs/network/internet-access) |
| 超时与并发 | Sandbox 总时长、单命令时长、文件大小、日志大小和租户并发均设上限。                      | 防止资源耗尽与账单失控；记录任务 ID、sandbox ID、模板版本、耗时和清理结果。                                                                                                                  |
| 文件       | 只上传最小输入；只从 `output/` 提取允许的文件类型；规范化路径。                         | 防止密钥泄漏、路径穿越和恶意产物传播。                                                                                                                                                       |
| 输出       | 将 stdout、HTML、文件名和错误信息视为不可信数据。                                       | 前端展示时转义；下载时核验 MIME、文件名和大小。                                                                                                                                              |
| 网络服务   | 默认不公开端口；预览服务使用短时、受鉴权的公开访问。                                    | Sandbox public URL 只用于确实需要的预览/回调场景。                                                                                                                                           |

> 上表中网络默认策略是建议。E2B 官方文档明确指出 Sandbox 默认有互联网访问；是否禁网取决于任务是否必须下载依赖或访问外部 API。不要因为使用 Sandbox 就省略鉴权、输入校验、速率限制与审计。

## 分阶段落地与验收

| 阶段               | 目标                                              | 完成标准                                              |
| ------------------ | ------------------------------------------------- | ----------------------------------------------------- |
| 0：安全基线        | 不向不可信用户开放现有宿主机 `run_command`。      | Agent 工具仅在内部受控测试可用，或已临时禁用。        |
| 1：连通性          | 安装 SDK、配置 Secret、跑通一次 create/run/kill。 | 无密钥泄漏、无运行中遗留 Sandbox。                    |
| 2：Sandbox 工具    | 用 E2B 文件与命令 API 替换 Agent 的宿主机工具。   | Agent 无法读取/写入应用宿主机文件系统。               |
| 3：Template 与策略 | 固定工具版本、结构化操作白名单、网络与资源上限。  | 同一任务可复现；无自由 shell 拼接；策略有自动化测试。 |
| 4：生产治理        | 接入 Inngest 重试清理、监控、限流和成本告警。     | 可按任务追踪 sandbox ID、状态、成本与清理结果。       |

## 待确认项

1. Agent 是否需要编辑整个仓库、只运行受控检查，还是允许执行用户提供的任意代码？这决定工作区复制策略和命令白名单。
2. 部署平台、E2B 项目/区域、账户套餐、期望并发与每任务预算尚未在仓库中体现；应据此设置 timeout、CPU/内存、并发阈值与告警。
3. 是否需要持久会话或预览 URL？若不需要，保持“每任务 create → kill”可显著简化泄漏与成本治理。
4. 任务产物是否需要写入数据库、对象存储或 Git 分支？需先定义可允许的文件类型、大小和租户隔离模型。

## 参考资料

### 官方资料

1. [E2B JavaScript SDK README](https://github.com/e2b-dev/e2b/tree/main/packages/js-sdk) — E2B，访问于 2026-08-04。`e2b` 安装、API Key、创建 Sandbox 与运行命令。
2. [Running commands in sandbox](https://e2b.dev/docs/commands) — E2B Docs，访问于 2026-08-04。`sandbox.commands.run()`。
3. [JavaScript SDK Sandbox reference](https://e2b.dev/docs/sdk-reference/js-sdk/latest/sandbox) — E2B Docs，访问于 2026-08-04。创建、连接、终止、超时、网络与信息 API。
4. [Sandbox lifecycle](https://e2b.dev/docs/sandbox) 与 [Sandbox persistence](https://e2b.dev/docs/sandbox/persistence) — E2B Docs，访问于 2026-08-04。kill、pause/resume、超时和状态保留。
5. [Internet access](https://e2b.dev/docs/network/internet-access) — E2B Docs，访问于 2026-08-04。默认出站网络、关闭网络与 allow/deny 规则。
6. [Template Quickstart](https://e2b.dev/docs/template/quickstart) — E2B Docs，访问于 2026-08-04。模板定义、构建与复用。
7. [Next.js: Environment Variables](https://nextjs.org/docs/app/guides/environment-variables) — Next.js Docs，访问于 2026-08-04。服务端变量与 `NEXT_PUBLIC_` 的浏览器内联规则。

### 本项目证据

- [`README.md`](../README.md)
- [`package.json`](../package.json)
- [`bun.lock`](../bun.lock)
- [`docker-compose.yml`](../docker-compose.yml)
- [`src/inngest/agent.ts`](../src/inngest/agent.ts)
