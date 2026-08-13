# Sparksite 项目 Vercel 部署与云托管平台选型调研报告

> 调研日期：2026-08-13 ｜ 适用项目：Sparksite (Next.js 16 + Inngest Agent Kit + E2B + Prisma + Clerk) ｜ 结论状态：已验证

---

## 一句话结论

**Vercel 是 Sparksite 前端与轻量 API 的最佳托管平台，但由于 Inngest 多步 Agent 循环与 E2B 沙箱调度的长耗时特性，必须在 `src/app/api/inngest/route.ts` 中显式配置 `export const maxDuration = 300` 并使用数据库连接池；对于希望彻底摆脱 Serverless 超时限制与数据库连接池瓶颈的场景，推荐使用 Railway 或 Zeabur 作为全栈/后台容器化托管平台。**

---

## 背景与问题范围

Sparksite 是一个基于 Next.js 16 App Router 构建的 AI 驱动 Web 应用生成平台，集成了以下核心服务：
1. **Next.js 16 (App Router + React 19)**：提供 UI 交互、tRPC API 路由与 SSR 页面。
2. **Inngest Agent Kit + DeepSeek**：后台运行长循环 Code Agent（最高 20 轮迭代），调用大模型并完成代码生成、总结与标题生成。
3. **E2B Sandbox**：远程创建并连接云端 Docker 沙箱，执行 Bash 命令与文件读写。
4. **Prisma ORM + PostgreSQL**：存储用户项目、消息历史、代码 Fragment 与 Usage 额度。
5. **Clerk Auth**：用户身份验证与 Session 管理。

在部署到生产环境（如 Vercel）时，开发者最常遇到的核心挑战包括：
- **Serverless 函数超时限制**：Vercel 默认 API Route 超时仅 15s（Hobby）或 60s/300s（Pro），而 AI Agent 网络多轮思考与沙箱构建容易超时。
- **数据库连接池耗尽 (Connection Exhaustion)**：Serverless 函数高并发冷启动会导致 PostgreSQL 数据库连接数瞬间挤爆。
- **Inngest Webhook 注册与双向通信**：Inngest Cloud 如何触发托管在 Vercel 上的 `/api/inngest` 路由。
- **多平台对比**：在 Vercel 之外，是否有对 AI Agent + 长时间后台任务更友好的替代托管方案（如 Railway、Zeabur、Render 等）？

---

## 当前项目现状

基于对 Sparksite 源码与配置的分析，项目当前的技术架构与部署约束如下：

1. **入口路由**：
   - Inngest 服务端点定义在 `src/app/api/inngest/route.ts`，导出 `GET`, `POST`, `PUT` 处理 Handler。
   - 依赖 `@inngest/agent-kit` 与 `@inngest/ai` 执行长任务，入口目前未配置 Vercel 专属的 `maxDuration` 参数。
2. **数据库客户端**：
   - `prisma/schema.prisma` 使用 `@prisma/adapter-pg` 与自定义生成目录 `output = "../src/generated/prisma"`。
   - 直连 PostgreSQL (`postgresql://...`)，尚未配置 Serverless 连接池或 Prisma Accelerate。
3. **环境依赖**：
   - 依赖 `E2B_API_KEY` 控制远程云沙箱（沙箱运行在 E2B 官方云端，不占用 Next.js 托管服务器 CPU/内存）。
   - 依赖 `DEEPSEEK_API_KEY` 进行大模型 Reasoning 调用。
   - 依赖 `CLERK_SECRET_KEY` 与 `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` 进行身份认证。

---

## 调研发现

### 1. Vercel 部署架构与 Inngest 长任务解决机制

Inngest 的工作原理是将复杂函数拆分为多个独立步（Steps），每一步执行完毕后向 Inngest Cloud 提交 Checkpoint，然后再由 Inngest 发起下一个 HTTP Webhook 请求。

```mermaid
sequenceDiagram
    autonumber
    actor User as 用户 (Client)
    participant Vercel as Vercel (Next.js)
    participant Inngest as Inngest Cloud
    participant E2B as E2B Cloud Sandbox
    participant DB as PostgreSQL (DB)

    User->>Vercel: 发起生成请求 (tRPC Mutation)
    Vercel->>DB: 扣减 Usage 额度 & 创建 Message
    Vercel->>Inngest: 触发 `codeAgent/run` 事件
    Inngest-->>Vercel: 响应事件已入队

    loop 多轮 Step 循环执行
        Inngest->>Vercel: POST /api/inngest (执行 Step)
        Vercel->>E2B: 创建/连接 Sandbox & 执行 Bash/Files
        E2B-->>Vercel: 返回命令输出 / 文件结构
        Vercel->>DB: 写入 Message & Fragment 记录
        Vercel-->>Inngest: 返回 Step 结果 & Checkpoint
    end

    User->>Vercel: 轮询/订阅项目状态
    Vercel-->>User: 返回生成好的 Web Preview & 代码
```

#### Vercel Serverless 超时与 Fluid Compute 说明
- **Hobby 账号**：普通 API Route 限制 15 秒，通过 `export const maxDuration = 60` 配合 Vercel Fluid Compute 可提升至最高 60 秒。
- **Pro / Enterprise 账号**：默认 15-60 秒，配置 `export const maxDuration = 300` 可提升至 300 秒（5 分钟）。
- **Inngest Checkpointing 匹配**：Inngest v4+ SDK 内置 checkpointing。在 Vercel 上设置 `maxDuration = 300` 时，单个 Inngest Step 的 `maxRuntime` 建议保持在 200 秒以内，确保有足够缓冲时间提交 Checkpoint 状态而不会被 Vercel 硬性 Kill。

### 2. 数据库连接池与 Prisma 在 Serverless 环境下的最佳实践

在 Serverless 架构（如 Vercel Edge/Serverless Functions）中，每次冷启动都会尝试建立新的数据库 TCP 连接，极易导致 PostgreSQL 报 `too many clients already` 错误。

- **解法 1：使用 Pooler 代理（推荐）**
  - 使用 Supabase Connection Pooler / Neon Connection Pooling (PGBouncer 模式，端口 6543 或带有 `?pgbouncer=true`)。
  - 在 `DATABASE_URL` 中指定连接池地址，在 `DIRECT_URL` 中指定直连地址供 Prisma Migration 使用。
- **解法 2：Prisma Accelerate**
  - 使用 Prisma 官方提供的 Serverless 缓存与连接池服务，在 `schema.prisma` 中切换为 `accelerate` provider。

---

## 与本项目的集成/影响

1. **`src/app/api/inngest/route.ts` 修改需求**：
   - 必须导出 `export const maxDuration = 300;`，防止在单轮复杂的 DeepSeek 代码生成与 Bash 命令执行中被 Vercel 超时截断。
2. **`package.json` Build 脚本修改**：
   - Vercel 构建时默认会执行 `npm run build`。由于 Prisma Client 输出了自定义目录 `src/generated/prisma`，构建命令需调整为 `"build": "prisma generate && next build"`，确保 Client 代码在 Next.js 编译前准备就绪。
3. **E2B 沙箱适配**：
   - E2B API 客户端属于轻量 HTTP/WebSocket SDK，与 Vercel 无缝兼容。沙箱内部执行耗时不会算入 Vercel 的 CPU 计费，仅按 HTTP 请求处理时间计费。

---

## 推荐方案与取舍

针对 Sparksite 项目，我们对主流部署平台进行了全面评估：

| 平台 | 部署模式 | 超时限制 | 数据库集成 | 优势 | 缺点/风险 | 对 Sparksite 建议 |
| --- | --- | --- | --- | --- | --- | --- |
| **Vercel** | Serverless / Edge | Hobby: 15s-60s<br>Pro: 300s | 需搭配外部 Supabase/Neon/Prisma Pooler | - 与 Next.js 16 零配置完美契合<br>- 自动 CDN 加速与预览链接<br>- 全球 Edge 性能极高 | - 需配置 `maxDuration`<br>- 高并发下需特别注意 PostgreSQL 连接池<br>- Hobby 计划对长任务受限 | **首选推荐（配合 Inngest + External Postgres）** |
| **Zeabur** | 原生 Node.js 容器 / Serverless | **无超时限制**（常驻容器模式） | 支持一键内网 Provision PostgreSQL | - 亚太/国内网络访问极佳<br>- 简单易用，支持 Git 自动部署<br>- 支持内网数据库，延迟低<br>- 不存在 Serverless 冷启动 | - 生态相比 Vercel 略小<br>- 域名预览与 Edge 节点较少 | **强烈推荐（适合国内/全栈常驻服务）** |
| **Railway** | Docker / Nixpacks 容器 | **无超时限制** | 内置一键 PostgreSQL + Redis | - 彻底无 Serverless 超时概念<br>- 原生支持长期运行的 Worker/Agent<br>- 计费按实际 CPU/RAM 资源使用量结算 | - 无免费额度（按使用量计费）<br>- 需要配置环境变量与域名映射 | **强烈推荐（适合大型 AI Agent 研发）** |
| **Render** | Web Service (Container) | **无超时限制** (HTTP Timeout 10m) | 内置 Managed PostgreSQL | - 传统 PaaS 体验稳定<br>- 支持 background worker 进程 | - 免费层有 15 分钟不访问休眠冷启动问题<br>- 构建与部署速度慢于 Vercel/Zeabur | **备选** |
| **Cloudflare Pages/Workers** | Edge Runtime | 30s | D1 / Hyperdrive | - 边缘网络极快 | - **不兼容 Node.js 原生 API**，`pg` 与部分 Agent 工具依赖在 Edge Runtime 下编译失败 | **不推荐** |

---

## 落地步骤

### 方案 A：部署至 Vercel（标准 Serverless 架构）

#### 步骤 1：调整项目配置文件

1. 修改 `src/app/api/inngest/route.ts`，导出 Vercel 最大运行时间：
```typescript
import { inngest } from "@/inngest/client";
import { codeAgentFunction } from "@/inngest/functions";
import { processCodeTask } from "@/inngest/agent";
import { serve } from "inngest/next";

// 显式声明 Vercel Serverless Function 超时时间 (单位: 秒)
export const maxDuration = 300;

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [codeAgentFunction, processCodeTask],
});
```

2. 修改 `package.json` 中的 `scripts.build`：
```json
"scripts": {
  "dev": "next dev",
  "build": "prisma generate && next build",
  "start": "next start",
  "lint": "eslint"
}
```

#### 步骤 2：在 Vercel 控制台导入与配置

1. 打开 [Vercel Dashboard](https://vercel.com/)，点击 **New Project** 并导入 GitHub 仓库 `WASIDJ/sparksite`。
2. 在 **Environment Variables** 选项卡中添加以下环境变量：

```env
# Database (建议使用 Neon / Supabase 带连接池的 URL)
DATABASE_URL="postgresql://user:password@ep-xyz-pooler.us-east-1.aws.neon.tech/sparksite?sslmode=require"

# Clerk Auth
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="pk_live_..."
CLERK_SECRET_KEY="sk_live_..."

# E2B Sandbox
E2B_API_KEY="e2b_..."

# Inngest Cloud
INNGEST_EVENT_KEY="ink_live_..."
INNGEST_SIGNING_KEY="signkey-prod-..."

# DeepSeek / AI Provider
DEEPSEEK_API_KEY="sk-..."
```

3. 点击 **Deploy** 启动首次构建。

#### 步骤 3：在 Inngest Cloud 中关联 Vercel 应用

1. 登录 [Inngest Cloud Dashboard](https://app.inngest.com/)。
2. 进入 **Apps** -> **Sync New App**。
3. 输入 Vercel 部署成功后的入口 URL：
   `https://<your-app>.vercel.app/api/inngest`
4. 确认 Sync 状态为 `Active`，Inngest 会自动识别 `codeAgent/run` 事件与后台函数。

---

### 方案 B：部署至 Zeabur / Railway（常驻容器架构，推荐长耗时任务）

若需要完全避开 Serverless 超时与数据库连接数限制：

1. 在 [Zeabur](https://zeabur.com) 或 [Railway](https://railway.app) 创建新项目。
2. **一键添加 PostgreSQL 数据库**服务，平台会自动生成内网 `DATABASE_URL`。
3. **绑定 GitHub 仓库**，平台会自动识别 Next.js 并使用 Node.js 容器环境运行。
4. 填写环境变量（Clerk、E2B、Inngest、DeepSeek）。
5. 启动服务，容器将以常驻 Node.js 服务器运行（支持 HTTP 长期挂起与 WebSocket 通信）。

---

## 风险、限制与待确认项

### 已确认项
1. **E2B 云端集成**：E2B 沙箱运行在独立的 Docker 基础设施中，部署在 Vercel 或 Zeabur 只需调用 REST API/SDK，不受宿主平台容器权限影响。
2. **Inngest 事件解耦**：Inngest 的 Step 重试机制能极大降低部署平台的瞬时失败率。

### 风险与待确认项
1. **Vercel Hobby 计划限制**：
   - Vercel Hobby 账号的 API Route 即使配置 `maxDuration = 300`，系统仍可能将其限制在 60 秒内。若在 Hobby 账号上使用，需确保 DeepSeek 响应与命令执行足够迅速，或者升级至 Vercel Pro。
2. **PostgreSQL 连接数监控**：
   - 部署上线后，需监控数据库的并发 Connection 数。若使用普通 PostgreSQL 实例而非 Neon/Supabase pooler，冷启动并发时可能会报 `Connection limit reached`。
3. **Clerk 生产环境域名授权**：
   - 部署到生产域名后，需在 Clerk Dashboard 的 **Domains** 中添加生成的自定义域名或 `*.vercel.app` 域名，避免 OAuth 重定向失败。

---

## 参考资料

1. **Vercel Documentation - Functions maxDuration**:
   [Vercel Serverless Function Execution Timeout](https://vercel.com/docs/functions/configuring-functions/duration) (访问日期: 2026-08-13)
2. **Inngest Official Documentation - Next.js & Vercel Deployment**:
   [Deploying Inngest Functions to Vercel](https://www.inngest.com/docs/deploy/vercel) (访问日期: 2026-08-13)
3. **E2B Official Documentation - Serverless Integration**:
   [E2B Sandbox SDK Reference](https://e2b.dev/docs) (访问日期: 2026-08-13)
4. **Prisma Official Documentation - Deployment to Vercel**:
   [Prisma Connection Pooling in Serverless](https://www.prisma.io/docs/orm/deployment/deployment-guides/deploying-to-vercel) (访问日期: 2026-08-13)
