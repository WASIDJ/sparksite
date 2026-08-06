# Inngest 重复步骤 ID 警告解析（Duplicate step ID / AUTOMATIC_PARALLEL_INDEXING）

> 调研日期：2026-08-06｜适用项目：sparksite（Next.js 16 + Inngest 4.14 + @inngest/agent-kit ^0.13.2 + E2B 沙箱）｜结论状态：已验证

## 一句话结论

这是 Inngest 的**步骤 ID 冲突警告**：你的 Agent 网络在**同一次 run 里并行执行了多个步骤，而它们恰好用了相同的步骤 ID**（本项目是 `read-files` / `write-files` 等固定 ID）。函数会继续运行，但 Inngest 靠步骤 ID 做"断点续跑缓存"，ID 重复且并行时缓存可能错配，重试结果可能不稳定——**需要修复，且修复方案是给每个并行调用一个"唯一且确定性"的步骤 ID**。

## 背景与问题范围

先回答三个基础问题，否则下面的警告看不懂：

**1. 什么是"步骤（step）"？**
Inngest 函数是"可恢复的长时间任务"。函数体里每次调用 `step.run(...)`、`step.sleep(...)` 等，就是把任务切成一个个**可独立重试、可断点续跑**的小单元。执行到第 5 步时崩了，重试时只重跑第 5 步，前 4 步的结果直接取缓存，不重复执行。

**2. 步骤 ID 是干什么的？**
`step.run` 的第一个参数就是步骤 ID，例如：

```ts
await step.run("read-files", async () => { ... });
//                ^^^^^^^^^^ 步骤 ID
```

Inngest 用这个 ID 作为**缓存键（memoization key）**：步骤跑完后，结果按 ID 存进 run 状态；之后（重试、函数升级、恢复执行）再用同一个 ID 查缓存，命中就直接返回旧结果，不重跑。

**3. 为什么"同一个 ID 出现多次"有时安全、有时警告？**

| 场景                                                             | 是否安全 | 原因                                                                                          |
| ---------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------- |
| **顺序**执行同 ID 步骤（如 for 循环里反复 `step.run("x", ...)`） | ✅ 安全   | 执行顺序确定，SDK 会自动给每次出现追加序号（`x:1`、`x:2`…）再哈希，重放时顺序一样，序号对得上 |
| **并行**执行链同时到达同 ID 步骤                                 | ⚠️ 警告   | 并行下"谁先到"不确定，自动追加的序号在重放时可能对不上 → 缓存错配                             |

官方文档明确：SDK 会为每个唯一步骤 ID 维护计数器，允许在循环里复用同一 ID（顺序安全）；但**跨并行链复用同一 ID 会导致意外行为**，于是抛 `AUTOMATIC_PARALLEL_INDEXING` 警告。

## 当前项目现状

问题出在 `src/inngest/functions.ts`。四个工具 handler 全部使用**固定字符串 ID**：

```ts
// 工具 bash
step?.run("run-bash-command", ...)   // 固定 ID
// 工具 read
step?.run("read-files", ...)         // 固定 ID  ← 警告的主角
// 工具 write
step?.run("write-files", ...)        // 固定 ID
// 工具 edit
step?.run("edit-file", ...)          // 固定 ID
```

当模型在**同一轮或跨轮并行**调用同一工具多次时（例如"帮我读 a.ts 和 b.ts 两个文件"，模型并行调两次 `read`），两个并行分支都执行 `step.run("read-files", ...)` → ID 冲突 → 警告：

```
Duplicate step ID "read-files" detected across parallel chains
{
  code: 'AUTOMATIC_PARALLEL_INDEXING',
  explanation: 'Using the same ID for steps in different parallel chains can cause unexpected behaviour. Your function is still running.',
  action: 'Use a unique ID for each step, especially those in parallel.'
}
```

### 为什么有害（错配过程图解）

```mermaid
flowchart TD
    A["同一次 run：模型并行调用 read 工具 ×2"] --> B1["分支1：step.run('read-files')<br/>读 a.ts"]
    A --> B2["分支2：step.run('read-files')<br/>读 b.ts"]
    B1 --> C1["Inngest 自动加索引<br/>read-files#1 → 内容A"]
    B2 --> C2["自动加索引<br/>read-files#2 → 内容B"]
    C1 --> D{"此时 run 崩溃 / 需要重试"}
    C2 --> D
    D --> E1["重放：分支1 先到<br/>命中 read-files#1 = 内容A ✅"]
    D --> E2["重放：分支2 先到?<br/>命中 read-files#1 = 内容A ❌<br/>本应读 b.ts 却拿到 a.ts 的内容"]
    E2 --> F["结果错配：工具返回给模型的<br/>文件内容张冠李戴"]
```

正常时 Inngest 检测到重复 ID 会自动加索引（`read-files#1`、`read-files#2`…）让 run 继续，所以**第一遍执行看起来正常**；但一旦发生重试/恢复，重新分配索引的顺序与第一次**不确定是否一致**，就可能把分支 A 的缓存结果喂给分支 B——例如让模型读到错误的文件内容，且这种错配极难排查。

> 佐证：真实案例 [mastra-ai/mastra#17319](https://github.com/mastra-ai/mastra/issues/17319)（`@mastra/inngest` 因同一 `operationId` 被调用两次触发完全相同的警告，函数继续运行但第二次调用被映射到了错误的 memoized 键，可能影响最终快照）。修复 [PR #17320](https://github.com/mastra-ai/mastra/pull/17320) 的做法就是给 ID 追加 phase 后缀使其唯一。

## 调研发现

### 发现 1：步骤 ID 是 Inngest 持久化的核心机制（官方）

- 每个步骤方法的第一个参数是 `id`，用于跨版本 memoize 步骤状态；`step.run` 成功后结果存入 run 状态，之后不再重跑。[官方文档](https://www.inngest.com/docs/learn/inngest-steps)
- SDK 对同一 ID 记录计数器，循环中复用同一 ID 是官方支持的做法（顺序安全）。[官方文档](https://www.inngest.com/docs/learn/inngest-steps)
- ID 在报告给执行器前会先哈希（Elixir SDK 文档：同 ID 多次出现时追加 `:1`、`:2` 再哈希）。[Inngest.StepTool](https://inngest.hexdocs.pm/Inngest.StepTool.html)

### 发现 2：并行链复用 ID 触发 `AUTOMATIC_PARALLEL_INDEXING`（官方 + 社区实证）

- 警告文本来自 Inngest SDK 错误码 `AUTOMATIC_PARALLEL_INDEXING`（[errors.ErrCode](https://jsr.io/@inngest/sdk/doc/internals/~/errors.ErrCode)），说明"跨并行链使用相同 ID 可能引起意外行为"。
- mastra issue #17319 / PR #17320 实证了同一 ID 在并行/重复执行路径下触发该警告，并确认后果是 memoized 键错配。

### 发现 3：AgentKit 工具内用 `step.run` 是官方推荐，但要注意并行（官方）

- AgentKit 官方推荐在工具 handler 内使用 `step.run` 获得 durable 能力（自动重试、并发控制）；工具也可建模为多步骤 Inngest Function（multi-steps tools 模式）。[AgentKit createTool](https://agentkit.inngest.com/reference/create-tool)、[Multi-steps tools](https://agentkit.inngest.com/advanced-patterns/multi-steps-tools)、[Durable AI Agent 博客](https://www.inngest.com/blog/ai-agents-inngest-durable-steps)
- 注意：AgentKit 网络嵌入含其他 `step.run` 的 Inngest 函数时，已有执行状态重置的已知问题报告（[agent-kit#196](https://github.com/inngest/agent-kit/issues/196)），本项目的 `network.run()` 与 `step.run("get-sandbox-url")` 组合值得留意，与本次警告是不同问题。

## 与本项目的集成/影响

关键结论 → 对本项目的影响：

| 调研发现                            | 对本项目的影响                                                                                                   |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| 顺序重复同 ID 安全                  | 本项目警告**不是**来自循环，而是网络并行工具调用，必须处理                                                       |
| 并行重复 ID 有错配风险              | 沙箱工具结果错配 = 模型读到错误文件/写入错误位置，直接影响 Agent 产出正确性                                      |
| ID 需确定性                         | 修复时**不能**用 `Math.random()` / `Date.now()` / 工具调用序号等每次不同的值，否则重放时找不到缓存，甚至破坏恢复 |
| AgentKit 工具内 step.run 是推荐模式 | 保留 `step.run` 结构是对的，只需让 ID 唯一即可，不必推翻现有设计                                                 |

## 推荐方案与取舍

### 方案 A（推荐）：用参数生成确定性步骤 ID

按工具入参生成稳定、唯一的 ID。改动最小，保留 durable 能力：

```ts
// src/inngest/functions.ts — read 工具
handler: async ({ files }, { step }) => {
  if (!files?.length) return { ok: false, error: "No files provided" };
  // 排序后拼接，保证同一组文件永远生成同一个 ID（顺序无关）
  const stepId = `read-files-${[...files].sort().join(",")}`;
  return await step?.run(stepId, async () => { ... });
},
```

其他工具同理：

```ts
// bash：按命令生成
const stepId = `bash-${command}`;
// edit：按路径生成
const stepId = `edit-${path}`;
// write：按路径+内容哈希生成（内容长，可哈希截断）
const stepId = `write-${files.map((f) => f.path).join(",")}`;
```

> ⚠️ 若**同一次 run 可能用完全相同参数并行调用两次**（如同一命令跑两次、同一文件读写两次），参数 ID 仍会冲突——此时需再加一个确定性维度（见风险节）。

### 方案 B：去掉工具 handler 内的 `step.run`

工具逻辑直接执行（不包 `step.run`），从根上消灭 ID 冲突：

```ts
handler: async ({ files }, { step }) => {
  const sandbox = await getSandbox(sandboxId);
  // ...直接执行，不调用 step.run
},
```

- 优点：零冲突、代码最简单。
- 代价：失去步骤级重试/断点（沙箱操作失败不会按步骤自动重试，run 恢复时不缓存结果）。
- 建议：仅当工具操作**幂等、廉价、可整体重试**时考虑。本项目沙箱写文件有副作用，整体重试可能重复写文件，需谨慎。

### 方案 C：把工具建模为独立 Inngest Function（官方 multi-steps tools 模式）

将每个工具实现为独立 Inngest 函数，通过 `step.invoke` / AgentKit 的 function tool 接入：

- 优点：步骤天然独立，ID 冲突由函数边界隔离；可配并发/限流；官方推荐的"复杂工具"形态。
- 代价：结构改动大，事件/返回协议要设计，短期成本高。
- 建议：适合工具数量增长、需要独立运维监控后再迁移；当前 4 个工具规模下方案 A 足够。

### 方案对比

| 方案                 | 适用场景                              | 优势                         | 代价/风险                       | 本项目建议                 |
| -------------------- | ------------------------------------- | ---------------------------- | ------------------------------- | -------------------------- |
| A 参数派生 ID        | 工具在 Inngest 函数内、参数可区分调用 | 改动小、保留 durable、确定性 | 相同参数并行仍冲突；ID 可能很长 | ✅ 首选，立即落地           |
| B 去掉 step.run      | 工具幂等、无副作用顾虑                | 零冲突、最简单               | 失去步骤重试/断点               | 暂不推荐（写文件有副作用） |
| C 独立 Function 工具 | 工具复杂、需独立监控限流              | 边界清晰、官方推荐形态       | 重构量大、协议成本              | 未来演进方向，非本次       |

## 落地步骤

1. **修改 `src/inngest/functions.ts`** 四个工具 handler，把固定 ID 替换为按参数派生的确定性 ID（见方案 A 代码）。
2. **回归验证**：
   - 触发一次 `test/hello.world`，任务描述里要求模型并行读多个文件（如"读 a.ts 和 b.ts"），观察 Inngest Dev Server / 云日志不再出现 `AUTOMATIC_PARALLEL_INDEXING`。
   - 人为制造一次重试（如中途 kill 沙箱或让 bash 命令失败），确认结果一致、文件内容未错配。
3. **本地检查**：`npx tsc --noEmit`（或 `bun run build`）确认类型无误。
4. 若后续工具变多，按方案 C 评估迁移。

## 风险、限制与待确认项

- **相同参数并行**：同一轮里模型用完全相同的 `files` / `command` 调两次工具，参数 ID 依旧冲突。缓解：ID 追加确定性来源（如任务轮次/步骤序号——注意必须**确定性**，不能是随机值），或对该情况接受自动索引（概率低、可观测）。待确认：AgentKit `network.run` 是否暴露稳定的迭代序号可安全用于 ID。
- **ID 长度**：`read-files-${files.join(",")}` 在文件多、路径长时 ID 会很长。Inngest 步骤 ID 实际长度上限未在文档明确，若超限报错需改为哈希短 ID（如 `crypto.createHash("sha1").update(...).digest("hex").slice(0, 12)`），**待验证**。
- **files 数组顺序**：同一组文件顺序不同会生成不同 ID（无害，只是不共享缓存）；`.sort()` 已规避。
- **警告 vs 错误**：该警告不会中断 run（`Your function is still running`），但会掩盖真正的并行 bug，日志噪音也影响排障。
- **agent-kit#196 状态重置问题**：与本警告无关，但同一函数内 `network.run()` + `step.run` 混用有已知执行状态重置报告，若后续观察到 agent 重复执行需单独排查。

## 参考资料

1. Inngest — *Steps in Inngest | Checkpointed, Retriable Units of Work*（步骤与 memoization 机制、循环复用 ID 说明）：<https://www.inngest.com/docs/learn/inngest-steps> （访问日期：2026-08-06）
2. Inngest — *step.run() | Execute a Step (TypeScript SDK v4)*（`id` 参数与 memoize 语义）：<https://www.inngest.com/docs/reference/typescript/v4/functions/step-run> （访问日期：2026-08-06）
3. Inngest — *Function Versioning*（步骤标识符与运行中修改函数的机制）：<https://www.inngest.com/docs/learn/versioning> （访问日期：2026-08-06）
4. mastra-ai/mastra — *Issue #17319：persistStepUpdate generates duplicate Inngest step IDs*（同主题真实案例，警告文本与本项目一致）：<https://github.com/mastra-ai/mastra/issues/17319> （访问日期：2026-08-06）
5. mastra-ai/mastra — *PR #17320：prevent duplicate step IDs in persistStepUpdate*（官方修复：追加 phase 后缀使 ID 唯一）：<https://github.com/mastra-ai/mastra/pull/17320> （访问日期：2026-08-06）
6. AgentKit by Inngest — *createTool*（工具 handler 内使用 step.run 的推荐做法）：<https://agentkit.inngest.com/reference/create-tool> （访问日期：2026-08-06）
7. AgentKit by Inngest — *Multi-steps tools*（工具建模为多步骤 Inngest Function 的模式）：<https://agentkit.inngest.com/advanced-patterns/multi-steps-tools> （访问日期：2026-08-06）
8. Inngest — *How to Build a Durable AI Agent with Inngest*（step.run 的 memoized 语义与工具执行）：<https://www.inngest.com/blog/ai-agents-inngest-durable-steps> （访问日期：2026-08-06）
9. Inngest.StepTool (Elixir SDK) — 同 ID 多次出现时追加 `:1`、`:2` 再哈希的行为佐证：<https://inngest.hexdocs.pm/Inngest.StepTool.html> （访问日期：2026-08-06）
10. inngest/agent-kit — *Issue #196：AgentKit Network Execution Issues with Inngest Step Integration*（相关但不同的已知问题）：<https://github.com/inngest/agent-kit/issues/196> （访问日期：2026-08-06）
