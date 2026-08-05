# E2B 与 Docker：区别、关系及 Sparksite 的选型建议

> 调研日期：2026-08-04 ｜适用项目：Sparksite（Next.js 16、Inngest、Agent Kit、PostgreSQL）｜结论状态：已验证

## 一句话结论

**E2B 与 Docker 不是同一层级的替代品。**Docker 是用镜像与容器来打包、运行应用的通用平台；E2B 是通过 API 提供、管理隔离云端 Sandbox 的服务，适合让 AI/用户触发的代码在应用基础设施之外执行。对本项目而言，`docker-compose.yml` 继续承担本地 PostgreSQL 开发环境；若要让 `codeAgent` 执行不可信命令，应将其从当前宿主机的 `child_process.exec` 迁移到 E2B，而不是把 Docker daemon 直接暴露给 Agent。

```mermaid
flowchart LR
  subgraph Local[开发/部署主机]
    App[Next.js + Inngest]
    Compose[Docker Compose]
    DB[(PostgreSQL 容器)]
    App --> Compose --> DB
  end

  subgraph Cloud[E2B 托管云端]
    API[E2B API]
    Sandbox[每个任务一个 Sandbox\n命令、文件、测试]
    API --> Sandbox
  end

  Agent[AI Agent / 用户任务] --> App
  App -->|可信的本地开发依赖| Compose
  App -->|不可信或资源密集代码| API
  Sandbox -->|日志、产物、受控结果| App
```

## 背景与问题范围

这里的“Docker”指 Docker Engine / Docker Compose 的容器工作流；“E2B”指 E2B Sandbox 服务及其 SDK。两者都能运行 Linux 命令和应用，因此表面上相似，但承担的责任不同：

- Docker 让团队定义镜像、运行容器、网络与卷；运行位置和运行时运维由使用者或其云平台负责。
- E2B 把创建、连接、文件传输、超时、暂停/恢复和销毁 Sandbox 封装为托管 API；调用方重点管理任务、密钥、预算和输入输出边界。

因此更准确的问题不是“选 E2B 还是 Docker”，而是：**哪些工作负载应留在受控的 Docker 环境，哪些需要按任务分配的远程隔离执行环境？**

## 当前项目现状

| 证据                                              | 当前含义                                                                                                                   | 对选型的影响                                                                             |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| [`docker-compose.yml`](../docker-compose.yml)     | 只定义了 `postgres:17-alpine`、命名卷和本地端口映射 `5433:5432`。                                                          | Docker Compose 已用于本地数据库依赖，不是 Agent 运行时。应保留这一用途。                 |
| [`package.json`](../package.json)                 | 有 Next.js、Inngest、`@inngest/agent-kit`、Prisma 等依赖；**没有** `e2b` 或 `@e2b/code-interpreter`。                      | README 中虽列出 E2B，但尚未完成 SDK 接入；不能假设生产环境已有 Sandbox。                 |
| [`src/inngest/agent.ts`](../src/inngest/agent.ts) | `run_command` 直接以 `execAsync(command, { cwd: process.cwd(), timeout: 60_000 })` 执行 Agent 提供的命令；还允许读写文件。 | 这是当前最高优先级的隔离缺口：Agent 命令可接触应用进程的工作目录与其权限，适合改为 E2B。 |
| [`README.md`](../README.md)                       | 将项目定位为带 E2B、Agent memory、Agent tools 的 Next.js 全栈 SaaS。                                                       | E2B 与产品目标一致，但需要把它作为服务端执行边界，而非前端功能。                         |

> **事实与推断**：上述“尚未完成 E2B 接入”和“隔离缺口”来自当前仓库代码；“应迁移到 E2B”是基于该事实作出的架构建议，不代表 E2B 已经配置完成。

## 核心差异

| 维度           | Docker                                                                                                                                                 | E2B Sandbox                                                                                         | 对 Sparksite 的含义                                                                                 |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| 产品层级       | 容器平台与工具链。Docker Engine 的 daemon 管理镜像、容器、网络、卷；Compose 编排多容器应用。                                                           | 面向应用代码的托管 Sandbox 服务与 SDK。通过 API 创建、执行命令、读写文件、查询/终止实例。           | Docker 管“环境如何打包与运行”；E2B 管“为一次远程任务提供隔离运行环境”。                             |
| 主要入口       | `Dockerfile`、`docker build/run`、`docker compose up`。                                                                                                | `Sandbox.create()`、命令/文件 API、模板与生命周期 API。                                             | 本地 Postgres 用 Compose；Agent 任务由服务端调用 E2B SDK。                                          |
| 环境定义与复用 | 镜像是创建容器的只读模板；Dockerfile 的每条指令形成层，可通过镜像仓库分发。                                                                            | Template 在构建时从容器文件系统开始配置并生成可启动 Sandbox 快照，随后由 SDK 创建实例。             | 依赖、测试工具和项目脚手架可放入 E2B Template，避免每个任务都安装。                                 |
| 运行位置与运维 | 可在笔记本、VM、数据中心或云上运行；团队要负责 daemon 访问、镜像、资源、网络、卷和升级策略。                                                           | E2B 运营云端 Sandbox 基础设施；应用仍要负责 API Key、创建频率、超时、网络策略、任务审计与费用控制。 | 不必给 Web 应用宿主机安装/开放 Docker API，但不能省略应用层治理。                                   |
| 生命周期与状态 | 容器可 start/stop/remove；未写入持久卷的改动会在容器删除后丢失。                                                                                       | 可 `kill`，也支持暂停/恢复；暂停可保留文件系统和内存状态，超时默认终止，可改为暂停。                | 一次性 Agent 作业应显式 `kill`；需要延续上下文的会话再考虑 pause/resume。                           |
| 安全责任       | Linux namespace/cgroup 提供隔离，但 Docker daemon 通常需要高权限；可控 daemon 的用户必须是可信用户。挂载宿主目录或错误开放 daemon API 可导致主机风险。 | 目标是将 agent 代码放在应用基础设施之外的独立 Sandbox；可在创建时关闭或限制出站网络。               | 不要把 Docker socket 或 `docker` 工具直接交给模型；E2B 也不能替代输入校验、权限、审计和网络最小化。 |
| 典型任务       | 本地开发服务、CI 构建、稳定的应用服务、镜像交付。                                                                                                      | AI 代码执行、临时预览、数据处理、需要每任务隔离的 agent 工具。                                      | 两者并用，而不是用 E2B 取代本地数据库容器。                                                         |

## Docker 与 E2B 的关系：可以叠加

E2B 并非“把 Docker 容器换了一个名字”。其 Template 构建过程会基于定义创建构建容器、提取并配置文件系统，再对运行中的 Sandbox 制作快照；E2B 还提供了在 Sandbox 内安装 Docker / Docker Compose 的官方模板示例。[E2B Template 工作原理](https://e2b.dev/docs/template/how-it-works)与[Docker 模板示例](https://e2b.dev/docs/template/examples/docker)共同说明：**Docker 可以是 E2B Sandbox 内的工具，但大多数 Agent 代码任务不需要再嵌套启动 Docker。**

```mermaid
sequenceDiagram
  participant User as 用户/Agent
  participant App as Sparksite + Inngest
  participant E2B as E2B API
  participant SBX as 每任务 Sandbox

  User->>App: 提交代码任务
  App->>App: 鉴权、限流、校验任务与预算
  App->>E2B: 创建指定 Template 的 Sandbox
  E2B-->>App: sandbox ID
  App->>SBX: 写入受控输入，执行命令/测试
  SBX-->>App: stdout、stderr、产物、退出结果
  App->>App: 校验并保存允许的结果
  App->>E2B: kill（一次性任务）
  App-->>User: 返回受控结果
```

只有当 Sandbox 中的任务确实需要构建或运行其他容器（例如验证一个 Compose 项目）时，才在 E2B Template 中安装 Docker；E2B 官方示例建议此类场景至少配置 2 CPU 和 2 GB RAM。嵌套 Docker 会增加启动时间、内存消耗和攻击面，不应作为普通 TypeScript/测试任务的默认方案。

## 推荐方案与取舍

### 推荐：分层并用

1. **保留 Docker Compose**：继续作为开发机上的 PostgreSQL 依赖管理方式。它简单、可复现，也匹配当前 `docker-compose.yml`。
2. **让 E2B 承担不可信执行**：在 Inngest 的后台步骤中创建 Sandbox，上传最小必要的任务输入，执行白名单化任务，取回经过验证的结果后终止。
3. **用 E2B Template 预装固定工具**：例如 Node 版本、包管理器、格式化/测试工具；不要把生产密钥、数据库连接串或整个工作目录镜像写入模板。
4. **不要让 Agent 操纵 Docker daemon**：特别是不要将 `/var/run/docker.sock` 挂载进 Agent 可访问的容器，也不要开放未受保护的 Docker Engine API。

| 方案                 | 适用场景                                     | 优势                                            | 代价与风险                                                             | 对本项目建议                                       |
| -------------------- | -------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------- |
| 仅 Docker / Compose  | 可信开发者运行本地 Postgres、CI 内受控构建。 | 快、可本地调试、现有配置已具备。                | 若让 Agent 接触宿主 `exec` 或 daemon，风险很高；需要自行维护运行环境。 | 保留给本地开发与受控 CI，不可作为通用 Agent 沙箱。 |
| 仅 E2B               | 所有临时代码任务均为远程隔离执行。           | API 化、任务隔离、生命周期与模板能力完整。      | 依赖外部服务、存在网络启动延迟与按量成本；本地数据库体验变差。         | 不建议替换 Compose/PostgreSQL。                    |
| Docker + E2B（推荐） | 本地/稳定服务与 AI 生成代码并存。            | 边界清晰：Docker 管开发依赖，E2B 管不可信任务。 | 需维护两套环境定义，并设计文件、日志、密钥和结果流转。                 | 最符合 README 的产品定位与当前代码现状。           |

## 在本项目中的落地步骤

1. **先收紧现有 Agent 工具（最高优先级）**：禁止把任意用户输入直接传给 `run_command`；至少限制工作目录、命令类别、参数、输出长度和超时。现有 `read_file`/`write_file` 也应限制在任务工作区，防止路径穿越。
2. **服务端接入 E2B**：安装通用 `e2b` SDK，将 `E2B_API_KEY` 放在部署平台的 secret manager；不要将其暴露给 Next.js 客户端组件或日志。
3. **替换执行边界**：将 [`src/inngest/agent.ts`](../src/inngest/agent.ts) 中 `execAsync` 的实际执行层改为“创建 Sandbox → 写入受控文件 → `commands.run` → 读取结果 → `kill`”。Inngest 的 `step.run` 仍负责重试与持久化，但 Sandbox ID 和清理逻辑必须可追踪、可幂等。
4. **创建最小 Template**：仅预装 Node、包管理器与所需测试/构建工具；通过锁文件安装依赖并固定版本。将每次任务的数据与代码放进独立目录。
5. **默认拒绝不必要网络**：E2B Sandbox 默认允许出站访问；对不需要下载依赖的任务设 `allowInternetAccess: false`，或采用 allow/deny 规则只放行必须的域名。
6. **结果与成本治理**：限制并发 Sandbox 数、每条命令与 Sandbox 总时长、文件大小和日志长度；在数据库/事件记录中保存任务 ID、sandbox ID、模板版本、状态、耗时与清理结果。
7. **再决定是否需要 Docker-in-E2B**：只有 agent 必须验证 Dockerfile/Compose 时才建立专用模板并配置足够资源；普通代码检查不要启用。

## 风险、限制与待确认项

- **当前 `run_command` 的宿主机执行是风险点**：它以应用工作目录运行 Agent 指定命令。迁移前不应把该 Agent 暴露给不受信任用户。
- **E2B 不是完整安全方案**：E2B 官方文档指出 Sandbox 默认拥有出站互联网访问；仍需限制 egress、验证输入/输出、隔离租户、控制 API Key 权限，并防止提示注入诱导危险任务。
- **暂停不等于免费或自动清理**：E2B 暂停 Sandbox 可保存内存和文件系统，且暂停实例不会自动按 TTL 删除；需要显式 `kill` 以释放资源。默认超时动作是 `kill`，改为 pause 前应先定义清理策略。
- **Docker 的安全性依赖配置**：Docker 官方强调 daemon 控制者应是可信用户；尤其不能把 Docker socket、主机根目录或不受保护的 daemon API 交给 Agent/用户。
- **待确认**：尚未看到项目的生产部署模型、任务工作区模型、E2B 账号套餐/区域、每任务预算及需要执行的命令集合。完成这些决策后，才能确定 Template 内容、超时、并发和网络白名单。

## 参考资料

### 官方资料

1. [What is Docker?](https://docs.docker.com/get-started/docker-overview/) — Docker Docs，访问于 2026-08-04。Docker 的定位、client–daemon 架构、镜像、容器、网络和卷。
2. [Docker Engine security](https://docs.docker.com/engine/security/) — Docker Docs，访问于 2026-08-04。namespace/cgroup、daemon 权限、socket/API 暴露及硬化注意事项。
3. [E2B Sandbox](https://e2b.dev/docs/sandbox) — E2B Docs，访问于 2026-08-04。Sandbox 生命周期、超时、信息查询与终止。
4. [Template: How it works](https://e2b.dev/docs/template/how-it-works) — E2B Docs，访问于 2026-08-04。Template 的构建容器、文件系统配置与 Sandbox 快照流程。
5. [Coding agents](https://e2b.dev/docs/use-cases/coding-agents) — E2B Docs，访问于 2026-08-04。将 Agent 代码与本地/生产基础设施隔离的使用场景。
6. [Internet access](https://e2b.dev/docs/sandbox/internet-access) — E2B Docs，访问于 2026-08-04。默认出站网络、关闭网络及 allow/deny 规则。
7. [Sandbox persistence](https://e2b.dev/docs/sandbox/persistence) — E2B Docs，访问于 2026-08-04。pause/resume、默认超时动作和已暂停 Sandbox 的保留规则。
8. [Docker / Docker Compose template](https://e2b.dev/docs/template/examples/docker) — E2B Docs，访问于 2026-08-04。在 E2B Sandbox 内运行 Docker/Compose 的模板示例与资源建议。

### 本项目证据

- [`README.md`](../README.md)
- [`package.json`](../package.json)
- [`docker-compose.yml`](../docker-compose.yml)
- [`src/inngest/agent.ts`](../src/inngest/agent.ts)
