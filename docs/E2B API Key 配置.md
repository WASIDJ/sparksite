`# E2B API Key 配置

> 记录日期：2026-08-05 ｜ 适用项目：Sparksite（e2b SDK 2.38.0）｜ 结论状态：已验证

## 问题现象

调用 `Sandbox.create("sparksite-nextjs-test-2")`（`src/inngest/functions.ts`）时报错：

```
AuthenticationError: API key is required, please visit the API Keys tab at
https://e2b.dev/dashboard?tab=keys to get your API key. You can either set the
environment variable `E2B_API_KEY` or you can pass it directly to the sandbox
like Sandbox.create({ apiKey: 'e2b_...' })
```

## 原因

**`.env` 里没有设置 `E2B_API_KEY`**。E2B 的 Node SDK 在创建/连接沙箱时会自动读取该环境变量，读取不到就抛 `AuthenticationError`。

## 解决方法（2 步）

### 1. 获取 API Key

去 **E2B 官方 Dashboard 的 API Keys 页**（需要登录 E2B 账号）：

> **<https://e2b.dev/dashboard?tab=keys>**

创建/复制一个 API Key（格式类似 `e2b_...`）。

官方文档：[E2B API Key 文档](https://e2b.dev/docs/api-key)

### 2. 填入 `.env`

在项目根目录 `.env` 中设置（文件已被 `.gitignore` 忽略，不会提交到仓库）：

```env
E2B_API_KEY="e2b_你的key"
```

> 注意：`E2B_ACCESS_TOKEN` 是 CLI 登录用的，和 SDK 的 `E2B_API_KEY` 是两回事，别混用。

## 修改后需要重启

`.env` 只会在进程启动时加载，**改完必须重启 dev server**，否则新 key 不生效：

```bash
# 停掉当前的 dev / inngest
make dev-all     # 或分别重启 make dev + make inngest
```

## 验证方式

重启后，在 Inngest Dev Server UI（`http://localhost:8288`）重跑一次 `hello-world` 函数，
或直接调用 tRPC 的 `invoke`（发送 `test/hello.world` 事件），不再报
`AuthenticationError` 即配置成功。

## 备选方案（不推荐，仅供临时调试）

SDK 也支持直接把 key 传给 `Sandbox.create({ apiKey: 'e2b_...' })`，但硬编码 key 在
代码里容易泄露（会被提交进 git），**推荐一律用 `.env`**。
