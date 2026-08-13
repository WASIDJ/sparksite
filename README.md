<div align="center">

# ✦ SparkSite

### 从一句话到可运行的 Web 应用

让 AI Agent 在隔离的云端沙箱中编写、运行并实时预览你的下一个想法。

[**简体中文**](./README.md) · [English](./README_EN.md)

[![GitHub Stars](https://img.shields.io/github/stars/WASIDJ/sparksite?style=flat-square&logo=github&label=Stars)](https://github.com/WASIDJ/sparksite/stargazers)
[![Last Commit](https://img.shields.io/github/last-commit/WASIDJ/sparksite?style=flat-square&logo=github&label=Last%20commit)](https://github.com/WASIDJ/sparksite/commits/main)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=000000)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=ffffff)](https://www.typescriptlang.org/)
[![Inngest](https://img.shields.io/badge/Inngest-Agent%20Kit-5E5CE6?style=flat-square)](https://www.inngest.com/)
[![E2B](https://img.shields.io/badge/E2B-Cloud%20Sandbox-FF8800?style=flat-square)](https://e2b.dev/)

[功能亮点](#-功能亮点) · [工作原理](#-工作原理) · [产品预览](#-产品预览) · [快速开始](#-快速开始) · [技术栈](#-技术栈)

</div>

<img src="docs/assets/10_project_success.png" alt="SparkSite 根据自然语言需求生成并预览音乐应用" width="100%" />

## SparkSite 是什么？

SparkSite 是一个 AI 原生的 Web 应用生成与即时预览平台。输入自然语言需求后，基于 [Inngest Agent Kit](https://www.inngest.com/) 与 DeepSeek 的 Code Agent 会在独立的 [E2B](https://e2b.dev/) 沙箱中创建文件、执行命令并迭代代码；生成结果则通过内置工作台立即呈现，支持网页预览与源码查看。

> [!NOTE]
> SparkSite 目前处于早期开发阶段，适合学习、实验与原型验证。请勿在未审查生成代码的情况下直接用于生产环境。

## ✨ 功能亮点

| | |
| --- | --- |
| **🤖 状态化 Code Agent**<br>Inngest Agent Kit 管理对话上下文、工具调用与多轮迭代，DeepSeek 负责理解需求并生成代码。 | **⚡ 隔离云端沙箱**<br>E2B 为每次生成提供独立运行环境，支持文件读写、命令执行、依赖安装与热更新。 |
| **🪟 预览与代码双视图**<br>在同一个工作台中切换交互式网页预览与源码，保留生成片段及历史结果。 | **🌍 中英文体验**<br>界面与 Agent 输出支持简体中文和英文，并将用户的语言偏好传递给响应生成流程。 |
| **🔐 身份与用量管理**<br>Clerk 提供注册、登录与会话管理，项目和额度数据由 PostgreSQL 与 Prisma 持久化。 | **🧩 端到端类型安全**<br>Next.js App Router、tRPC、TanStack Query、Zod 与 TypeScript 贯通前后端数据链路。 |

## 🧭 工作原理

```mermaid
sequenceDiagram
    autonumber
    actor User as 用户
    participant UI as SparkSite · Next.js
    participant API as tRPC / API
    participant Flow as Inngest Workflow
    participant Agent as DeepSeek Code Agent
    participant Sandbox as E2B Sandbox

    User->>UI: 用自然语言描述应用
    UI->>API: 创建项目并提交任务
    API->>Flow: 触发持久化生成流程
    loop 分析、编写与验证
        Flow->>Agent: 提供上下文和工具结果
        Agent->>Sandbox: 读写文件 / 执行命令
        Sandbox-->>Agent: 返回源码、日志和运行状态
    end
    Flow-->>API: 保存消息、文件快照和预览地址
    API-->>UI: 返回生成结果
    Sandbox-->>UI: 提供实时交互预览
```

## 🖼️ 产品预览

### 描述你的想法

<img src="docs/assets/01_home_page.png" alt="SparkSite 首页与自然语言输入框" width="100%" />

<details>
<summary><strong>查看完整生成流程与更多页面</strong></summary>

#### Agent 正在生成应用

<img src="docs/assets/08_project_working.png" alt="SparkSite 项目生成中" width="100%" />

#### Inngest 后台任务

<img src="docs/assets/09_inngest_backend.png" alt="Inngest 开发服务器中的 Agent 任务" width="100%" />

#### 定价页面

<img src="docs/assets/02_pricing_page.png" alt="SparkSite 定价页面" width="100%" />

</details>

## 🚀 快速开始

### 前置条件

- [Bun](https://bun.sh/) 与 PostgreSQL
- [Clerk](https://clerk.com/)、[DeepSeek](https://platform.deepseek.com/) 和 [E2B](https://e2b.dev/) 账号

### 1. 克隆并安装依赖

```bash
git clone https://github.com/WASIDJ/sparksite.git
cd sparksite
bun install
```

### 2. 配置环境变量

在项目根目录创建 `.env`：

```dotenv
# PostgreSQL
DATABASE_URL="postgresql://user:password@localhost:5432/sparksite"

# DeepSeek & E2B
DEEPSEEK_API_KEY="sk-..."
E2B_API_KEY="e2b_..."

# Clerk
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="pk_test_..."
CLERK_SECRET_KEY="sk_test_..."
NEXT_PUBLIC_CLERK_SIGN_IN_URL="/sign-in"
NEXT_PUBLIC_CLERK_SIGN_UP_URL="/sign-up"
NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL="/"
NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL="/"

# Inngest（部署环境需要）
INNGEST_EVENT_KEY="..."
INNGEST_SIGNING_KEY="..."
```

> [!IMPORTANT]
> `.env` 包含敏感凭据，不要将它提交到版本控制中。

### 3. 同步数据库

```bash
bunx prisma db push
```

### 4. 启动开发环境

分别打开两个终端：

```bash
# Terminal 1 · Next.js
bun dev

# Terminal 2 · Inngest Dev Server
npx --ignore-scripts=false inngest-cli@latest dev
```

打开 [http://localhost:3000](http://localhost:3000)，开始描述你想构建的应用。

### 5. 运行检查

```bash
bun test
bun run lint
```

## 🛠️ 技术栈

| 领域 | 技术 |
| --- | --- |
| Web | [Next.js 16](https://nextjs.org/) · [React 19](https://react.dev/) · [TypeScript 5](https://www.typescriptlang.org/) |
| Agent | [Inngest Agent Kit](https://www.inngest.com/) · DeepSeek V4 |
| 沙箱 | [E2B](https://e2b.dev/) |
| API 与数据 | [tRPC 11](https://trpc.io/) · [TanStack Query](https://tanstack.com/query) · [Zod 4](https://zod.dev/) |
| 数据库 | [PostgreSQL](https://www.postgresql.org/) · [Prisma 7](https://www.prisma.io/) |
| 身份认证 | [Clerk](https://clerk.com/) |
| UI | [Tailwind CSS 4](https://tailwindcss.com/) · [shadcn/ui](https://ui.shadcn.com/) · Base UI · Lucide |
| 测试 | [Bun Test](https://bun.sh/docs/cli/test) |

## 📁 项目结构

```text
sparksite/
├── prisma/                  # 数据模型与迁移
├── src/
│   ├── app/                 # Next.js App Router 页面与 API 路由
│   ├── components/          # 通用组件、代码视图与 UI primitives
│   ├── inngest/             # Agent、工具与持久化工作流
│   ├── lib/                 # Prisma、i18n、额度与通用工具
│   ├── modules/             # Home、Projects、Messages、Usage 业务模块
│   ├── trpc/                # tRPC 客户端、服务端与路由
│   └── prompt.ts            # Code Agent 系统提示词
└── docs/assets/             # README 与产品截图
```

## 🤝 参与贡献

欢迎提交 Issue 和 Pull Request。开始较大改动前，建议先创建 Issue 说明目标与实现思路；提交代码时请确保测试和 lint 均通过。

---

<div align="center">

用自然语言点亮下一个想法。⚡

[回到顶部](#-sparksite)

</div>
