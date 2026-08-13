# Sparksite ⚡️

> 仿 Lovable / Bolt 的 AI 驱动 Web 应用生成与即时预览全栈平台。

Sparksite 是一个基于 Next.js 16、Inngest Agent Kit、DeepSeek 与 E2B 沙箱构建的 AI 原生 Web 应用开发平台。用户只需输入自然语言需求，AI Agent 网络即可在真实的云端沙箱中自动创建文件、执行命令、修补代码、迭代功能，并生成实时的交互式 Preview。

---

## ✨ 核心特性

- 🤖 **AI 多 Agent 协作网络 (Inngest Agent Kit + DeepSeek)**
  - 基于 Inngest Agent Kit 构建的状态化 Code Agent 网络。
  - 自动管理上下文历史（Agent Memory），智能调用沙箱工具（Bash、Read、Write、Edit）。
  - 动态生成针对用户需求的自然语言总结与生成片段（Fragment）标题。
- ⚡️ **真实云端沙箱环境 (E2B Sandbox)**
  - 运行独立的 Next.js 容器，支持实时依赖安装与热重载代码预览。
- 🌐 **国际化 (i18n) 智能适配**
  - 支持多语言（如中文、英文等）界面切换。
  - 自动向 Agent Prompt 注入对应语言指令，确保生成的总结与 Fragment 标题符合用户偏好的语言。
- 🗂️ **交互式 Preview & 代码编辑器**
  - 内置实时 Web iframe 预览与文件树/代码浏览（File Explorer）。
  - 支持代码 Fragment 的历史版本回溯与实时切换。
- 🔒 **端到端类型安全与用户认证**
  - 基于 Clerk 的用户鉴权与权限管理。
  - 全栈 tRPC + Prisma (PostgreSQL) + React Query 带来极致类型安全。
- 🛡️ **优雅的错误捕获与降级机制**
  - 集成 `react-error-boundary` 带来流畅容错处理。

---

## 🛠️ 技术栈

| 维度 | 技术选型 |
| --- | --- |
| **全栈框架** | [Next.js 16](https://nextjs.org/) (App Router, React 19) |
| **AI & Agent 架构** | [Inngest Agent Kit](https://www.inngest.com/), DeepSeek v4 API |
| **代码执行沙箱** | [E2B Sandbox](https://e2b.dev/) |
| **API & 通信** | [tRPC v11](https://trpc.io/), [Inngest](https://www.inngest.com/) 异步后台函数 |
| **数据库 & ORM** | [PostgreSQL](https://www.postgresql.org/), [Prisma ORM v7](https://www.prisma.io/) |
| **用户认证** | [Clerk](https://clerk.com/) |
| **UI 框架与样式** | [Tailwind CSS v4](https://tailwindcss.com/), [Shadcn UI](https://ui.shadcn.com/), Lucide Icons |
| **国际化 (i18n)** | 自研 lightweight i18n context + Agent prompt resolution |
| **测试框架** | [Bun Test](https://bun.sh/) |

---

## 📁 目录结构

```text
src/
├── app/                  # Next.js App Router 路由与页面入口
│   ├── (auth)/           # 认证路由 (Clerk)
│   ├── api/              # API 路由 (tRPC, Inngest)
│   └── projects/         # 项目视图与 Preview 主界面
├── components/           # 全局 UI 组件与 Error Boundary
├── inngest/              # Inngest 后台 Agent 函数、工具定义与状态管理
│   ├── functions.ts      # Code Agent 网络与 response/title 生成器
│   ├── utils.ts          # Agent 输出解析与 E2B 沙箱连接
│   └── type.ts           # 类型定义与配置常量
├── lib/                  # 基础工具库 (i18n, sandbox file normalization, usage credits)
├── modules/              # 业务模块 (Home, Projects, Messages, Usage)
│   ├── projects/         # 项目视图 UI、预览 iframe、代码文件树
│   └── message/          # 消息通信与 Agent 任务触发
├── prompt.ts             # Agent System Prompts 定义
└── trpc/                 # tRPC 客户端与服务器设置
```

---

## 🚀 快速开始

### 1. 环境准备

确保安装了 [Bun](https://bun.sh/) (推荐) 或 Node.js (v20+)。

### 2. 安装依赖

```bash
bun install
```

### 3. 配置环境变量

复制 `.env.example` 并填入必要的环境变量：

```env
# Database
DATABASE_URL="postgresql://user:password@localhost:5432/sparksite"

# Clerk Auth
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="pk_test_..."
CLERK_SECRET_KEY="sk_test_..."

# E2B & Inngest
E2B_API_KEY="e2b_..."
INNGEST_EVENT_KEY="..."
INNGEST_SIGNING_KEY="..."

# DeepSeek / AI Provider
DEEPSEEK_API_KEY="sk-..."
```

### 4. 数据库迁移

```bash
bunx prisma db push
```

### 5. 启动本地开发服务器

```bash
# 启动 Next.js 前端应用
bun dev

# 启动 Inngest Dev Server (调试 Agent 后台函数)
npx inngest-cli@latest dev
```

打开浏览器访问 [http://localhost:3000](http://localhost:3000)。

---

## 🧪 单元测试

运行项目内置的单元测试：

```bash
bun test
```

---

## 📄 许可证

MIT License
