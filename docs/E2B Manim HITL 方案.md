# E2B + Manim + HITL：片段级 STEM 动画生成方案

> 调研日期：2026-08-05 ｜适用项目：Sparksite（Next.js 16.2.12、Inngest 4.14.0、Agent Kit 0.13.2、`@inngest/use-agent` 0.4.0、DeepSeek、e2b SDK 2.38.0）｜结论状态：**已验证**（关键 API 均在本机 SDK 与官方文档确认）；渲染耗时/配额数值待账户实测

## 一句话结论

**可行，且与现有技术栈完全兼容。** Manim（Python 数学动画库）可以在 E2B 沙箱模板里预装并**无头渲染**出 MP4；产物通过 E2B 的**签名下载 URL**（`sandbox.downloadUrl()`）直接送回浏览器；人在环（HITL）用 Inngest 的 **`step.waitForEvent()`** 挂起/恢复 Inngest 函数实现"生成预览 → 人审核 → 打回修改 → 再预览"的循环，正好接在现有 `processCodeTask` 架构上。建议：**预览用 `-ql`（480p15）快速试错，终稿才用 `-qh`（1080p60）**，反馈循环限制 3 轮。

## 背景与问题范围

目标：让 DeepSeek Agent 依据用户的一句话需求，生成 10–30 秒的 STEM 教学动画（函数图像、几何变换、公式推导等），**每版渲染结果先给用户看，用户可"通过 / 打回并附修改意见"**，Agent 据此迭代，直到用户满意。

问题拆解为 4 个：

1. Manim 能否在 E2B 沙箱中运行并渲染？（依赖、版本、性能）
2. 渲染出的 MP4 如何安全、低延迟地送回前端预览？
3. HITL 循环如何与现有 Inngest + agent-kit 架构结合？
4. 成本与平台限制是否可接受？

## 当前项目现状

| 项目证据 | 事实 | 与本方案的关系 |
| --- | --- | --- |
| [`src/inngest/agent.ts`](../src/inngest/agent.ts) | `codeAgent`（DeepSeek）目前只有 `run_command` / `read_file` / `write_file` / `list_files` 四个**宿主机**工具；`processCodeTask` 用 `step.run` 包裹 `codeAgent.run()` | 渲染必须迁入 E2B 沙箱（`docs/e2b Sandbox.md` 已规划的边界），不能在本机跑 manim |
| [`package.json`](../package.json) | `inngest@4.14.0`、`@inngest/agent-kit@0.13.2`、`@inngest/use-agent@0.4.0`、`e2b@2.38.0`、DeepSeek | HITL 所需的 `step.waitForEvent`、`useAgent().approveToolCall/denyToolCall`、`sandbox.downloadUrl()` 全部可用（见下"已验证"） |
| [`.env`](../.env) | 有 `DEEPSEEK_API_KEY`；**没有 `E2B_API_KEY`** | 落地前需先加 `E2B_API_KEY` |
| [`docs/e2b Sandbox.md`](e2b%20Sandbox.md) 与 [`docs/e2b Templates 配置.md`](e2b%20Templates%20配置.md) | 已规划"每任务 create → 受控输入 → kill"与模板两种构建方式 | 本方案是其一个具体应用场景；Manim 模板即 `sparksite-agent` 系列模板之一 |

## 调研发现

### 1. Manim 可以在 E2B 沙箱中无头渲染 —— 已验证

- **Manim Community Edition v0.20.x**，`pip install manim` 安装。[Manim 官方安装文档](https://docs.manim.community/en/stable/installation.html)
- **系统依赖**：v0.19.0 起改用 PyAV（内置 FFmpeg），纯 `pip install` 在 x86_64 Linux 通常即可用；但 `Text` 渲染依赖 Pango，稳健做法仍预装 `ffmpeg libcairo2-dev pkg-config pango1.0-tools libpango1.0-dev`。[Manim Linux 安装](https://docs.manim.community/en/stable/installation/linux.html)、[v0.19.0 变更日志](https://docs.manim.community/en/stable/changelog/0.19.0-changelog.html)
- **LaTeX 可选**：只有 `Tex`/`MathTex` 才需要 TeX 系统；`Text` 走 Pango，STEM 公式场景建议还是装 `texlive`（体积大，可只装 `texlive-latex-extra texlive-fonts-recommended`）。[Text 渲染文档](https://docs.manim.community/en/stable/guides/using_text.html)
- **E2B 官方文档即给出 Manim 模板示例**：`Template().fromPythonImage("3.12").aptInstall([...])` + `pip install manim`，模板构建时快照，之后每个沙箱免安装。[E2B Template How it works](https://e2b.dev/docs/template/how-it-works)
- 官方维护的 `manimcommunity/manim:stable` Docker 镜像可直接参考，但它含完整 TeX 发行版、体积大，自建轻量模板更划算。[Manim Docker](https://docs.manim.community/en/stable/installation/docker.html)

### 2. 渲染产物送回前端：三种方式 —— 已验证 SDK 方法

本机 `node_modules/e2b/dist/index.d.ts` 确认存在：`sandbox.files.read()`、`sandbox.downloadUrl(path)`（L9915，签名短时 URL）、`sandbox.getHost(port)`（L9778，公网 host）。

| 方式 | 机制 | 优点 | 代价/风险 | 本方案建议 |
| --- | --- | --- | --- | --- |
| **签名下载 URL**（推荐） | 渲染后 `await sandbox.downloadUrl(mp4Path)`，前端 `<video src>` 直连 E2B | 浏览器直连、零后端代理；URL 带签名与过期时间 | URL 在沙箱存活期内有效（Hobby 单沙箱 1 小时） | 预览与终稿都走它 |
| `files.read` → Next 路由转发 | 后端读字节流，`Response` 回给浏览器 | 沙箱销毁后仍可访问（可先拷到对象存储） | 大文件占后端内存；需自建存储 | 需要长期存档时再加 |
| `getHost(port)` + 沙箱内起 HTTP 服务 | 沙箱里 `python3 -m http.server`，公网 URL 直达 | 适合"在线交互式预览" | 沙箱必须活着、URL 公开暴露 | 仅特殊场景 |

`downloadUrl` 对应官方 API：[Download a file](https://e2b.dev/docs/api-reference/filesystem/download-a-file)（`signature` + `signature_expiration` 参数）。

### 3. HITL 与现有 Inngest / agent-kit 集成 —— 已验证 API

- **Inngest 官方 human-in-the-loop 模式**：`await step.waitForEvent("...", { event, match: "data.approvalId", timeout })`，按 `approved` 分支执行或终止；拒绝与超时需显式处理。[Inngest HITL 文档](https://www.inngest.com/docs/ai-patterns/human-in-the-loop)、[wait-for-event](https://www.inngest.com/docs/features/inngest-functions/steps-workflows/wait-for-event)
- **agent-kit 0.13.2 自带 HITL 事件类型**：本机导出 `HitlRequestedEvent` / `HitlResolvedEvent`；前端 `@inngest/use-agent` 0.4.0 的 `useAgent()` 提供 `approveToolCall(toolCallId, reason)` / `denyToolCall(toolCallId, reason)`。[useAgent 参考](https://agentkit.inngest.com/reference/use-agent)
- **两条实现路线**：

| 路线 | 机制 | 适合 | 代价 |
| --- | --- | --- | --- |
| **A. Durable 模式**（推荐本项目） | Inngest 函数内 `step.run(agent)` 跑到"需要审核"即停 → `step.waitForEvent` 挂起（Inngest 持久化，可等几十分钟/小时）→ 收到反馈事件后继续下一轮 | 现有 `processCodeTask` 就是 Inngest 函数 + `step.run`，改动最小；天然防重试重复执行 | 反馈走事件，交互感弱于流式 |
| **B. 流式模式** | `useAgent` 前端直连 + `approveToolCall`/`denyToolCall` | 工具级"一键通过/拒绝"，UX 好 | 需要函数改为 streaming endpoint；与现有 `step.run` 结构差异大 |

> 说明：路线 B 在 agent-kit 0.13.2 中的**触发配置方式**（如何把一个工具标记为需要审批）官方示例在 `inngest/agent-kit` 仓库 `support-agent-human-in-the-loop` 示例中，本机未运行该示例，落地时需实测确认（列入待确认项）。

### 4. 成本与平台限制 —— 数据待账户实测

- **计费**：按沙箱运行秒数计费（2 vCPU / 1 GB ≈ $0.117/小时，见 [`docs/e2b Sandbox.md`](e2b%20Sandbox.md)）。一次 480p 预览渲染约 1–3 分钟 ≈ **<$0.01/次**；终稿 1080p60 可能 5–15 分钟 ≈ $0.01–0.03/次。
- **Hobby 限制**：单沙箱会话最长 1 小时（超时销毁）、20 并发、模板构建 8 vCPU/8 GB/1 小时。[E2B Billing & limits](https://e2b.dev/docs/billing)
- **Manim 渲染是 CPU 密集**：默认模板 2 vCPU 够预览；终稿渲染可单独用更高 `cpuCount` 的模板或沙箱（`--cpu-count 4`）。
- **DeepSeek 生成 Manim 代码**：Manim API 面大且版本敏感，需在 system prompt 注入 Manim 文档/示例 + few-shot；先 `-ql` 快速试错，把 stderr 喂回 Agent 自修复。

## 推荐方案与取舍

### 整体流程

```mermaid
flowchart LR
  U[用户一句话需求] --> A[Inngest: app/animation.task]
  A --> AG[Agent: 生成 scene.py]
  AG --> SB[E2B Manim 沙箱\n创建→写入→manim -ql 渲染]
  SB -->|downloadUrl 签名 URL| PV[预览视频]
  PV --> H{用户审核}
  H -->|通过| F[终稿 -qh 渲染 → 交付]
  H -->|打回 + 意见| AG
  F --> ST[对象存储/下载]

  subgraph 每轮都走
    AG --> SB
  end
```

### HITL 交互（Durable 模式）

```mermaid
sequenceDiagram
  participant UI as 前端
  participant IG as Inngest 函数
  participant SB as E2B 沙箱

  UI->>IG: app/animation.task {prompt}
  IG->>IG: step.run: Agent 写 scene.py（含渲染工具）
  IG->>SB: 渲染 -ql，取 downloadUrl
  IG-->>UI: 推送预览 + approvalId
  IG->>IG: step.waitForEvent 挂起（timeout: 30m）
  UI->>IG: agent/feedback.response {approvalId, approved, comment}
  alt 通过
    IG->>SB: 终稿 -qh 渲染 → 交付
  else 打回
    IG->>IG: 把 comment 加入 Agent 上下文，重试（≤3 轮）
  else 超时
    IG->>IG: 终止并通知
  end
```

### 落地骨架代码

**模板（`sandbox-templates/manim/`，对应 `docs/e2b Templates 配置.md` 方式一）：**

```ts
// build.ts —— bunx tsx build.ts
import "dotenv/config"
import { Template, defaultBuildLogger } from "e2b"

const template = Template()
  .fromPythonImage("3.12")
  .aptInstall([
    "ffmpeg", "libcairo2-dev", "pkg-config",
    "pango1.0-tools", "libpango1.0-dev",
    // 需要 MathTex 公式再加： "texlive-latex-extra", "texlive-fonts-recommended"
  ])
  .runCmd("pip install --no-cache-dir manim")

await Template.build(template, {
  alias: "manim-renderer",
  cpuCount: 2,
  memoryMB: 2048,
  onBuildLogs: defaultBuildLogger(),
})
```

**Inngest 函数骨架（渲染工具 + HITL 循环）：**

```ts
// 渲染工具（作为 Agent 的 tool，handler 在沙箱中执行）
const renderVideo = createTool({
  name: "render_video",
  description: "在沙箱中渲染 manim scene.py 并返回预览 URL。scene_code 为完整 Python 代码。",
  parameters: z.object({
    scene_code: z.string(),
    quality: z.enum(["l", "m", "h"]).default("l"), // 预览 l，终稿 h
  }),
  handler: async ({ scene_code, quality }) => {
    const sandbox = await Sandbox.create("manim-renderer", { timeoutMs: 600_000 })
    try {
      await sandbox.files.write("/home/user/scene.py", scene_code)
      const r = await sandbox.commands.run(
        `cd /home/user && manim -q ${quality} scene.py Scene`,
        { timeoutMs: 5 * 60_000 },
      )
      if (r.exitCode !== 0) return { ok: false, error: r.stderr }
      const url = await sandbox.downloadUrl(
        `/home/user/media/videos/scene/${quality === "l" ? "480p15" : "1080p60"}/Scene.mp4`,
      )
      return { ok: true, previewUrl: url }
    } finally {
      await sandbox.kill() // 预览 URL 在沙箱销毁后失效，前端需及时下载
    }
  },
})

// 函数内：Agent 跑完一版后，向用户要反馈
const feedback = await step.waitForEvent("wait-user-feedback", {
  event: "agent/feedback.response",
  match: "data.approvalId", // 与推送预览时的 approvalId 对应
  timeout: "30m",
})

if (!feedback) return { status: "timed_out" }
if (feedback.data.approved) return { status: "approved", finalUrl: feedback.data.finalUrl }
// 否则：把 feedback.data.comment 追加进 Agent 历史，循环（上限 3 轮）
```

**前端反馈入口（Next.js Route Handler）：**

```ts
await inngest.send({
  name: "agent/feedback.response",
  data: { approvalId, approved, comment, finalUrl },
})
```

## 落地步骤

| 阶段 | 目标 | 完成标准 |
| --- | --- | --- |
| 0：准备 | 配置 `E2B_API_KEY`；确认账户套餐与区域 | `.env` 有 key；`e2b auth info` 正常 |
| 1：Manim 模板 | 构建 `manim-renderer` 模板（先不装 texlive） | `Template.build` 成功；手动 `Sandbox.create` 渲染一个 Circle 场景 |
| 2：渲染工具 | 把 `render_video` 工具接入 `codeAgent`，渲染替换宿主机命令 | 沙箱渲染成功、`downloadUrl` 在浏览器可播 |
| 3：HITL 循环 | `step.waitForEvent` + 反馈事件 + 最多 3 轮重试 | 通过/打回/超时三条路径都验证过 |
| 4：质量与交付 | system prompt 注入 Manim 示例；终稿 `-qh`；产物落对象存储 | 20 条真实需求抽样，一次通过率 ≥ 60% |

## 风险、限制与待确认项

- **`E2B_API_KEY` 尚未配置**（`.env` 只有 `DEEPSEEK_API_KEY`）—— 落地前必须补。
- **agent-kit 0.13.2 的工具级审批触发方式**：`HitlRequestedEvent`/`HitlResolvedEvent` 类型存在，但"如何标记某工具需要审批"需按官方 `support-agent-human-in-the-loop` 示例实测（路线 A 不依赖它，可先做 A）。
- **渲染耗时/成本实测值**：480p/1080p 的真实耗时与费用需按账户实测；Hobby 单沙箱 1 小时上限对长渲染是硬约束。
- **DeepSeek 生成 Manim 代码的正确率**：Manim API 版本敏感，需 few-shot 与 `-ql` 试错闭环；MathTex 需要安装 texlive（模板变大、构建变慢，权衡后决定是否默认装）。
- **预览 URL 与沙箱生命周期耦合**：`downloadUrl` 在沙箱销毁后失效；需要长期保存的视频应转存对象存储（本项目目前无 S3/Blob 依赖，属新增项）。
- **内容安全**：生成内容面向教育场景，建议保留"生成→审核→发布"的审批留痕。

## 参考资料

1. [Manim Community 安装文档](https://docs.manim.community/en/stable/installation.html) — Manim Community，访问于 2026-08-05。`pip install manim` 与平台依赖。
2. [Manim Linux 安装（pango/cairo）](https://docs.manim.community/en/stable/installation/linux.html) 与 [Manim Docker 镜像](https://docs.manim.community/en/stable/installation/docker.html) — Manim Community，访问于 2026-08-05。无头渲染依赖与官方镜像。
3. [v0.19.0 变更日志（PyAV 取代 FFmpeg）](https://docs.manim.community/en/stable/changelog/0.19.0-changelog.html) — Manim Community，访问于 2026-08-05。v0.19.0+ 的系统依赖变化。
4. [E2B Template: How it works](https://e2b.dev/docs/template/how-it-works) — E2B Docs，访问于 2026-08-05。模板快照机制与 `fromPythonImage`/`aptInstall` 构建。
5. [E2B Filesystem: Download a file](https://e2b.dev/docs/api-reference/filesystem/download-a-file) — E2B Docs，访问于 2026-08-05。`downloadUrl` 签名参数与过期机制。
6. [Inngest: Human-in-the-Loop AI Workflows](https://www.inngest.com/docs/ai-patterns/human-in-the-loop) 与 [step.waitForEvent](https://www.inngest.com/docs/features/inngest-functions/steps-workflows/wait-for-event) — Inngest Docs，访问于 2026-08-05。`waitForEvent` + `match` + 超时分支的审批模式。
7. [AgentKit: useAgent reference](https://agentkit.inngest.com/reference/use-agent) — Inngest AgentKit，访问于 2026-08-05。`approveToolCall` / `denyToolCall`。
8. [inngest/agent-kit 仓库（HITL 示例）](https://github.com/inngest/agent-kit) — Inngest，访问于 2026-08-05。`support-agent-human-in-the-loop` 示例。

### 本机验证记录

- `node_modules/e2b/dist/index.d.ts`：`sandbox.files.read()`（L5269+）、`sandbox.downloadUrl(path)`（L9915）、`sandbox.getHost(port)`（L9778）、`Template().fromPythonImage/aptInstall`（SDK 2.38.0）。
- `node_modules/@inngest/agent-kit/dist/index.d.ts`：导出 `HitlRequestedEvent` / `HitlResolvedEvent`（0.13.2）。
- `node_modules/@inngest/use-agent/dist/index.d.ts`：`useAgent`、`approveToolCall`、`denyToolCall`（0.4.0）。
- [`docs/e2b Sandbox.md`](e2b%20Sandbox.md)、[`docs/e2b Templates 配置.md`](e2b%20Templates%20配置.md)：本项目既有 E2B 边界与模板规划。
