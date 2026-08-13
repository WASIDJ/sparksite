<div align="center">

# ✦ SparkSite

### From one sentence to a runnable web app

Let AI agents build, run, and preview your next idea inside an isolated cloud sandbox.

[简体中文](./README.md) · [**English**](./README_EN.md)

[![GitHub Stars](https://img.shields.io/github/stars/WASIDJ/sparksite?style=flat-square&logo=github&label=Stars)](https://github.com/WASIDJ/sparksite/stargazers)
[![Last Commit](https://img.shields.io/github/last-commit/WASIDJ/sparksite?style=flat-square&logo=github&label=Last%20commit)](https://github.com/WASIDJ/sparksite/commits/main)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=000000)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=ffffff)](https://www.typescriptlang.org/)
[![Inngest](https://img.shields.io/badge/Inngest-Agent%20Kit-5E5CE6?style=flat-square)](https://www.inngest.com/)
[![E2B](https://img.shields.io/badge/E2B-Cloud%20Sandbox-FF8800?style=flat-square)](https://e2b.dev/)

[Highlights](#-highlights) · [How it works](#-how-it-works) · [Preview](#-product-preview) · [Quick start](#-quick-start) · [Tech stack](#-tech-stack)

</div>

<img src="docs/assets/10_project_success.png" alt="SparkSite generating and previewing a music app from a natural-language request" width="100%" />

## What is SparkSite?

SparkSite is an AI-native platform for generating and instantly previewing web applications. Describe what you want in natural language, and a Code Agent powered by [Inngest Agent Kit](https://www.inngest.com/) and DeepSeek will create files, run commands, and iterate on the implementation inside an isolated [E2B](https://e2b.dev/) sandbox. The built-in workspace then presents the result with an interactive preview and source-code view.

> [!NOTE]
> SparkSite is in early development and is intended for learning, experimentation, and prototyping. Always review generated code before using it in production.

## ✨ Highlights

| | |
| --- | --- |
| **🤖 Stateful Code Agent**<br>Inngest Agent Kit manages conversation context, tool calls, and multi-step iteration while DeepSeek interprets requirements and generates code. | **⚡ Isolated cloud sandbox**<br>E2B provides a dedicated runtime for every generation, with file operations, shell commands, dependency installation, and hot reload. |
| **🪟 Preview and code views**<br>Switch between an interactive web preview and source code in one workspace while keeping generated fragments and previous results. | **🌍 Chinese and English UX**<br>The interface and agent output support Simplified Chinese and English, carrying the selected language through the response pipeline. |
| **🔐 Authentication and usage**<br>Clerk handles sign-up, sign-in, and sessions, while PostgreSQL and Prisma persist projects and usage credits. | **🧩 End-to-end type safety**<br>Next.js App Router, tRPC, TanStack Query, Zod, and TypeScript connect the full data path. |

## 🧭 How it works

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant UI as SparkSite · Next.js
    participant API as tRPC / API
    participant Flow as Inngest Workflow
    participant Agent as DeepSeek Code Agent
    participant Sandbox as E2B Sandbox

    User->>UI: Describe an app in natural language
    UI->>API: Create a project and submit the task
    API->>Flow: Trigger the durable generation workflow
    loop Analyze, implement, and verify
        Flow->>Agent: Provide context and tool results
        Agent->>Sandbox: Read/write files and run commands
        Sandbox-->>Agent: Return source, logs, and runtime state
    end
    Flow-->>API: Save messages, file snapshots, and preview URL
    API-->>UI: Return the generated result
    Sandbox-->>UI: Serve the interactive preview
```

## 🖼️ Product preview

### Describe your idea

<img src="docs/assets/01_home_page.png" alt="SparkSite home page and natural-language prompt input" width="100%" />

<details>
<summary><strong>See the full generation flow and more screens</strong></summary>

#### The agent is generating an app

<img src="docs/assets/08_project_working.png" alt="A project being generated in SparkSite" width="100%" />

#### Inngest background runs

<img src="docs/assets/09_inngest_backend.png" alt="Agent runs in the Inngest development server" width="100%" />

#### Pricing page

<img src="docs/assets/02_pricing_page.png" alt="SparkSite pricing page" width="100%" />

</details>

## 🚀 Quick start

### Prerequisites

- [Bun](https://bun.sh/) and PostgreSQL
- [Clerk](https://clerk.com/), [DeepSeek](https://platform.deepseek.com/), and [E2B](https://e2b.dev/) accounts

### 1. Clone and install

```bash
git clone https://github.com/WASIDJ/sparksite.git
cd sparksite
bun install
```

### 2. Configure environment variables

Create `.env` in the project root:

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

# Inngest (required for a deployed environment)
INNGEST_EVENT_KEY="..."
INNGEST_SIGNING_KEY="..."
```

> [!IMPORTANT]
> `.env` contains sensitive credentials. Never commit it to version control.

### 3. Sync the database

```bash
bunx prisma db push
```

### 4. Start the development environment

Open two terminals:

```bash
# Terminal 1 · Next.js
bun dev

# Terminal 2 · Inngest Dev Server
npx --ignore-scripts=false inngest-cli@latest dev
```

Visit [http://localhost:3000](http://localhost:3000) and describe the app you want to build.

### 5. Run checks

```bash
bun test
bun run lint
```

## 🛠️ Tech stack

| Area | Technologies |
| --- | --- |
| Web | [Next.js 16](https://nextjs.org/) · [React 19](https://react.dev/) · [TypeScript 5](https://www.typescriptlang.org/) |
| Agent | [Inngest Agent Kit](https://www.inngest.com/) · DeepSeek V4 |
| Sandbox | [E2B](https://e2b.dev/) |
| API and data | [tRPC 11](https://trpc.io/) · [TanStack Query](https://tanstack.com/query) · [Zod 4](https://zod.dev/) |
| Database | [PostgreSQL](https://www.postgresql.org/) · [Prisma 7](https://www.prisma.io/) |
| Authentication | [Clerk](https://clerk.com/) |
| UI | [Tailwind CSS 4](https://tailwindcss.com/) · [shadcn/ui](https://ui.shadcn.com/) · Base UI · Lucide |
| Testing | [Bun Test](https://bun.sh/docs/cli/test) |

## 📁 Project structure

```text
sparksite/
├── prisma/                  # Data models and migrations
├── src/
│   ├── app/                 # Next.js App Router pages and API routes
│   ├── components/          # Shared components, code view, and UI primitives
│   ├── inngest/             # Agents, tools, and durable workflows
│   ├── lib/                 # Prisma, i18n, usage, and shared utilities
│   ├── modules/             # Home, Projects, Messages, and Usage domains
│   ├── trpc/                # tRPC clients, server helpers, and routers
│   └── prompt.ts            # Code Agent system prompts
└── docs/assets/             # README and product screenshots
```

## 🤝 Contributing

Issues and pull requests are welcome. For significant changes, please open an issue first to discuss the goal and approach. Make sure tests and lint checks pass before submitting code.

---

<div align="center">

Spark your next idea with natural language. ⚡

[Back to top](#-sparksite)

</div>
