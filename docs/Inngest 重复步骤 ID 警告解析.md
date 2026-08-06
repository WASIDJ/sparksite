# Inngest 重复步骤 ID 警告解析（Duplicate step ID / AUTOMATIC_PARALLEL_INDEXING）

> 记录日期：2025-08-06
> 场景：AgentKit agent 网络并行调用工具时报如下警告

```
Duplicate step ID "read-files" detected across parallel chains
{
  code: 'AUTOMATIC_PARALLEL_INDEXING',
  explanation: 'Using the same ID for steps in different parallel chains can cause unexpected behaviour. Your function is still running.',
  action: 'Use a unique ID for each step, especially those in parallel.'
}
```

## 结论

这是 **Inngest 的步骤 ID 冲突警告**，良性但需要修复：函数会照常运行，但并行分支中的步骤可能被错误匹配（脏数据/错配缓存），重试时结果可能不稳定。

## 含义

`AUTOMATIC_PARALLEL_INDEXING`（自动并行索引）表示：**同一个 function run 里，两条以上的并行执行链都到达了相同 ID 的步骤**。

Inngest 检测到后会自动给重复 ID 追加索引（`read-files#1`、`read-files#2`…）让 run 继续跑，但会警告。

## 为什么会发生（本项目根因）

问题在 `src/inngest/functions.ts`（约第 67 行）：

```ts
createTool({
  name: "read",
  ...
  handler: async ({ files }, { step }) => {
    ...
    return await step?.run("read-files", async () => { ... });  // ← 固定 ID
  }),
}),
```

使用 **AgentKit 的 agent 网络**时，当模型在**同一次 run 里并行/并发调用 `read` 工具多次**（并行读多个文件、或多个 agent 同时读文件），每次 handler 执行都会调用 `step.run("read-files", ...)`——多个并行分支共享同一个步骤 ID。`write-files` 同理。

### 为什么有害

Inngest 用步骤 ID 作为**持久化 memoization/检查点键**。函数崩溃或重试时，Inngest 按 ID 匹配"这个步骤之前成功过没、结果是什么"。并行分支里 ID 重复且依赖自动索引，索引顺序在真正并行下**不确定** → 重放时可能把分支 A 的缓存结果错配给分支 B（例如读到错误的文件内容）。

## 怎么修

给每个并行调用一个**唯一且确定性**的步骤 ID（不要用 `Math.random()` / `Date.now()`，会破坏重放稳定性）：

```ts
handler: async ({ files }, { step }) => {
  if (!files?.length) return { ok: false, error: "No files provided" };
  // 用文件列表生成稳定、唯一的 ID
  const stepId = `read-files-${[...files].sort().join(",")}`;
  return await step?.run(stepId, async () => {
    const sandbox = await getSandbox(sandboxId);
    const contents: Record<string, string> = {};
    for (const path of files) {
      try { contents[path] = await sandbox.files.read(path); }
      catch (e) { return `Read failed: ${e} \n path: ${path}`; }
    }
    return contents;
  });
},
```

> 注意：若同一次 run 可能用**完全相同的 files 数组**并发调用两次，还需要再加一个来源维度（如 agent 名称 / 工具调用序号）保证绝对唯一。

## 相关网址

官方文档：

- 步骤与幂等性（步骤 ID 作为 memoization 键的机制说明）：<https://www.inngest.com/docs/learn/inngest-steps>
- 并行步骤指南（并行分支的行为）：<https://www.inngest.com/docs/guides/step-parallelism>
- `step.run` 参考：<https://www.inngest.com/docs/reference/typescript/functions/step-run>
- 幂等性处理指南：<https://www.inngest.com/docs/guides/handling-idempotency>

社区讨论（同主题）：

- <https://www.answeroverflow.com/m/1437478688026525726>
