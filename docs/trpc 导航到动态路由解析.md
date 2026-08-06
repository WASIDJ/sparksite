# trpc mutation 成功后如何跳转到动态路由详情页（解析）

> 调研日期：2026-08-06｜适用项目：sparksite（Next.js 16.2.12 App Router + tRPC v11.18 + @trpc/tanstack-react-query + TanStack Query v5 + Prisma 7 + superjson）｜结论状态：已验证

## 一句话结论

`createProject.mutate()` 走的是 tRPC → HTTP → 服务端 `projectRouter.create`，由 **Prisma 创建 Project 并返回完整记录（含自动生成的 uuid `id`）**；`onSuccess(data)` 拿到这个 `data.id` 后调用 **`useRouter().push()`（App Router 客户端导航）**，Next.js 在**客户端**把 URL 切换为 `/projects/<uuid>`，再让 **`src/app/projects/[projectId]/page.tsx` 这个动态段路由**匹配并渲染。整条链路不需要任何手动刷新或服务端跳转——**跳转的"导航"发生在浏览器端，路由的"解析"由 App Router 的文件系统约定完成**。

## 背景与问题范围

要回答"这段代码是怎么跳到 `/projects/[projectId]` 页面的"，需要拆成四个独立问题，每个都有对应的项目事实：

1. `data` 从哪来？—— tRPC mutation 的返回值（服务端 `project.create` 的返回体）。
2. `router.push` 是什么？—— `next/navigation` 的 `useRouter`（App Router 专用），触发客户端导航。
3. 为什么 `/projects/<uuid>` 能匹配到那个文件？—— App Router 动态段 `[projectId]` 的文件系统约定。
4. 页面怎么拿到 `projectId`？—— Next.js 15+ 的 `params` 是 **Promise**，`await` 后取 `projectId`。

## 当前项目现状

### 1. 触发端（`src/app/page.tsx`，客户端组件）

```tsx
"use client";                                        // 必须：hooks 只能在客户端组件用

const trpc = useTRPC();                              // @trpc/tanstack-react-query 的 hook
const router = useRouter();                          // next/navigation，App Router 导航 hook

const createProject = useMutation(
  trpc.project.create.mutationOptions({              // 类型安全：输入/输出都由 AppRouter 推导
    onSuccess: (data) => {
      router.push(`/projects/${data.id}`);           // ← 跳转就发生在这里
    },
    onError: (err) => {
      toast.error("Failed to invoke Inngest", { description: err.message });
      console.error(err);
    },
  }),
);
```

### 2. 服务端（`src/modules/projects/server/procedures.ts`）

```ts
create: baseProcedure
  .input(z.object({ value: z.string().min(1).max(1000) }))
  .mutation(async ({ input }) => {
    const createProject = await prisma.project.create({
      data: {
        name: generateSlug(2, { format: "title" }),
        userId: ctx.userID ?? "default-user-id",
        messages: { create: { content: input.value, role: "USER", type: "RESULT" } },
      },
    });
    await inngest.send({ name: "codeAgent/run", data: { value: input.value, projectId: createProject.id } });
    return createProject;                            // ← 返回完整记录，data.id 就是这里来的
  }),
```

关键点：`prisma.project.create` 默认**返回整条新记录**，`id` 由 Prisma 生成（`schema.prisma` 中 `id String @id @default(uuid())`），所以 `data.id` 是一个 uuid 字符串，例如 `a3f1…`。

### 3. 目标路由（`src/app/projects/[projectId]/page.tsx`，Server Component）

```tsx
interface Props {
  params: Promise<{ projectId: string }>;   // Next.js 15+：params 是 Promise
}
const Page = async ({ params }: Props) => {
  const { projectId } = await params;       // await 后得到路径参数
  return <h1>Project ID: {projectId}</h1>;
};
```

## 调研发现

### 发现 1：`useRouter` 必须来自 `next/navigation`（App Router）

- App Router 的客户端导航 hook 是 `next/navigation` 的 `useRouter`，其 `push(url)` 触发**客户端（软）导航**：只替换当前页并增量加载新路由所需数据，不整页刷新（[Next.js useRouter 文档](https://nextjs.org/docs/app/api-reference/functions/use-router)）。
- 组件必须声明 `"use client"` 才能使用它——本项目 `page.tsx` 顶部已声明。
- 若从 `next/router`（Pages Router）导入会直接报错/行为不符，这是最常见的坑。

### 发现 2：`data` 是 tRPC mutation 的返回值，类型由路由推导

- `mutationOptions` 是 `@trpc/tanstack-react-query` v11 提供的写法（本项目 `@trpc/tanstack-react-query@^11.18.0`），它把 `project.create` 的**输入 schema 和返回类型**都绑定到 `useMutation` 上，因此 `onSuccess` 里的 `data` 自动就是服务端返回的 `Project` 记录，`.id` 有类型提示（[tRPC + TanStack Query 文档](https://trpc.io/docs/client/tanstack-react-query)）。
- `onSuccess` 是 TanStack Query 的 mutation 生命周期回调，在 mutation 成功后以返回值为参数执行（[TanStack Query Mutations 指南](https://tanstack.com/query/latest/docs/framework/react/guides/mutations)）。

### 发现 3：`[projectId]` 是 App Router 动态段，URL 段直接映射为 params

- App Router 文件系统约定：文件夹名带 `[]` 即为动态段，`/projects/<任意值>` 匹配 `app/projects/[projectId]/page.tsx`，路径中的值会成为该页 `params` 的 `projectId`（[Next.js Dynamic Routes](https://nextjs.org/docs/app/building-your-application/routing/dynamic-routes)）。

### 发现 4：Next.js 15+ 的 `params` 是 Promise，必须 `await`

- 自 Next.js 15 起，动态路由页面的 `params`（以及 `searchParams`）改为 **Promise**，同步访问会告警/失败；本项目页面已正确 `await params`（[Next.js 15 升级说明](https://nextjs.org/blog/next-15)、[page.js 文件约定](https://nextjs.org/docs/app/api-reference/file-conventions/page)）。

### 发现 5：本项目的 tRPC 网络层

- `src/trpc/client.tsx`：`createTRPCContext<AppRouter>()` + `useTRPC()`，`httpBatchLink` 指向 `/api/trpc`，superjson 做序列化（`Project` 为纯 JSON 可序列化对象，无需额外转换）。
- `src/app/api/trpc/[trpc]/route.ts`：`fetchRequestHandler` 处理 POST。
- 根布局 `src/app/layout.tsx` 用 `TRPCReactProvider` 包裹，所以任何页面都能用 `useTRPC()`。

## 与本项目的集成/影响

```mermaid
sequenceDiagram
    participant U as 用户(浏览器)
    participant P as page.tsx (客户端组件)
    participant Q as TanStack Query useMutation
    participant T as tRPC httpBatchLink
    participant R as /api/trpc fetch handler
    participant S as projectRouter.create
    participant D as Prisma → PostgreSQL
    participant N as Next.js Router (客户端)
    participant V as [projectId]/page.tsx (Server Component)

    U->>P: 点击 "Invoke background jobs"
    P->>Q: createProject.mutate({ value })
    Q->>T: POST /api/trpc (batch, superjson)
    T->>R: HTTP 请求
    R->>S: 调用 project.create
    S->>D: prisma.project.create → 生成 uuid id
    D-->>S: Project 记录
    S-->>R: 返回完整 Project
    R-->>Q: superjson 反序列化 → data
    Q-->>P: onSuccess(data)
    P->>N: router.push(`/projects/${data.id}`)
    N->>V: 客户端导航 + 匹配 [projectId] 动态段
    V-->>U: 渲染 "Project ID: <uuid>"
```

```mermaid
flowchart TD
    A["page.tsx (use client)"] -->|"useMutation(trpc.project.create)"| B["/api/trpc (fetch handler)"]
    B --> C["projectRouter.create (服务端)"]
    C --> D["prisma.project.create<br/>id = uuid (自动生成)"]
    D --> E["返回完整 Project 记录"]
    E --> F["onSuccess(data)"]
    F --> G["useRouter().push('/projects/' + data.id)"]
    G --> H["App Router 客户端导航<br/>URL: /projects/&lt;uuid&gt;"]
    H --> I["匹配 app/projects/[projectId]/page.tsx"]
    I --> J["await params → projectId"]
    J --> K["渲染详情页"]
```

**对本项目的影响：**

- 该链路**无需改动即可工作**：`data.id` 来自服务端返回、`[projectId]` 已存在、页面已按 Promise 语法写好。这是"tRPC mutation → 客户端导航"的标准模式。
- 详情页目前是**纯展示页**（只显示 id），没有回查数据库。后续要显示真实项目内容，应在该 Server Component 里用 `trpc.project.getById`（通过 `src/trpc/server.tsx` 的 `trpc` options proxy 或 `caller`）按 `projectId` 查询，或改为客户端组件用 `useQuery(trpc.project.getMany.queryOptions())` 过滤——当前 `projectRouter` 只有 `getMany` / `create`，**缺 `getById`**（见待确认项）。
- 跳转后新页面是 Server Component + 客户端导航：Next.js 会在导航时服务端渲染新路由，浏览器 URL 同步变化，刷新后仍是同一 URL（因为 URL 就是 `/projects/<uuid>`），这是优于"history 状态/query 参数"方案的直接原因。

## 推荐方案与取舍

| 方案 | 适用场景 | 优势 | 代价/风险 | 对本项目建议 |
| ---- | -------- | ---- | --------- | ------------ |
| **A. mutation 返回 id + `router.push`（现状）** | 创建后立即进入详情页 | 代码最少、类型安全、URL 可直接分享/刷新 | 依赖服务端返回 id；onSuccess 与渲染时序需注意 loading 态 | ✅ 保持现状 |
| B. 用 query 参数 `/projects?id=xx` 传递 | 列表页筛选/多状态 | 不依赖动态段 | URL 语义弱、需额外解析 | 不推荐（已有动态段） |
| C. 创建后留在本页，用 refetch/乐观更新展示 | 不需要独立详情页 | 无导航开销 | 无独立 URL、难深链 | 详情页已有独立价值时不选 |
| D. 服务端 redirect（`redirect()` 在 mutation 内） | 表单提交走 server action 场景 | 无需客户端回调 | tRPC mutation 是 RPC 不是页面提交，拿不到 router | 本项目不适用 |

## 落地步骤

1.（无需操作）确认 `page.tsx` 顶部有 `"use client"`、`useRouter` 来自 `next/navigation`——已满足。
2.（验证）本地 `bun run dev`，输入值后点击按钮 → 观察 URL 变为 `/projects/<uuid>`，页面显示 `Project ID: <uuid>`；Network 面板可见一次 `/api/trpc` POST。
3.（可选增强）在 `projectRouter` 增加 `getById: baseProcedure.input(z.object({ id: z.string() })).query(...)`，让 `[projectId]/page.tsx` 通过 `src/trpc/server.tsx` 的 `caller`/`trpc` 代理按 id 取数据再渲染，页面才有真实内容。
4.（可选增强）`onError` 已正确 toast；如需"跳转前短暂 loading"，用 `createProject.isPending` 禁用按钮（`page.tsx` 已做 `disabled={createProject.isPending}`）。

## 风险、限制与待确认项

- **待确认：`projectRouter.getById` 缺失**——详情页目前拿不到项目数据（只有 id）。若需求是"详情页显示项目内容"，需新增该 query；这是下一步功能缺口，不是本链路 bug。
- **跳转目标必须存在**：`router.push` 到不存在的动态段页面会 404；当前 `[projectId]/page.tsx` 存在，安全。
- **`onSuccess` 里导航的时序**：mutation 状态是异步的，`isPending` 期间连点按钮会重复创建项目（服务端每次 `create` 都生成新 uuid）；如需防重复，可加 `disabled={createProject.isPending}`（已有）或服务端幂等（如按 `userId+value` 去重）——**待验证是否必要**。
- **`ctx.userID` 目前是占位**：`createTRPCContext` 回退 `process.env.USER_ID ?? null`，`procedures.ts` 里 `ctx.userID ?? "default-user-id"` 兜底，多人共用默认值，后续接真实鉴权时需调整（与跳转链路无关，但影响 `userId` 归属）。
- **Next 版本约束**：`params` 为 Promise 是 Next 15+ 约定，升级到 Next 16（本项目 16.2.12）后**不要**改成同步访问。

## 参考资料

1. Next.js — *useRouter (App Router)*：<https://nextjs.org/docs/app/api-reference/functions/use-router> （访问日期：2026-08-06）
2. Next.js — *Dynamic Routes*（`[folder]` 动态段与 params 映射）：<https://nextjs.org/docs/app/building-your-application/routing/dynamic-routes> （访问日期：2026-08-06）
3. Next.js — *page.js File Convention*（params 为 Promise、Server Component 约定）：<https://nextjs.org/docs/app/api-reference/file-conventions/page> （访问日期：2026-08-06）
4. Next.js Blog — *Next.js 15*（params/searchParams 改为 Promise 的变更说明）：<https://nextjs.org/blog/next-15> （访问日期：2026-08-06）
5. TanStack Query — *Mutations Guide*（onSuccess 生命周期与返回数据）：<https://tanstack.com/query/latest/docs/framework/react/guides/mutations> （访问日期：2026-08-06）
6. tRPC — *TanStack Query Integration*（mutationOptions / useTRPC 用法）：<https://trpc.io/docs/client/tanstack-react-query> （访问日期：2026-08-06）
7. tRPC — *HTTP Batch Link*（本项目客户端传输层）：<https://trpc.io/docs/client/links/httpBatchLink> （访问日期：2026-08-06）
