# React Query 核心概念笔记

> 本文整理自开发过程中遇到的实际报错与疑问，适合 React 新手阅读。

---

## 1. `useQuery` vs `useSuspenseQuery`

### `useQuery`（传统用法）

数据刚开始请求时是 `undefined`，你需要自己写 `if/else` 来判断加载状态：

```tsx
import { useQuery } from "@tanstack/react-query";

const ProjectView = () => {
  const { data: project, isLoading, isError } = useQuery(...);

  // 必须手动处理加载中
  if (isLoading) return <div>加载中...</div>;

  // 必须手动处理报错
  if (isError) return <div>出错了</div>;

  // 读取时可能需要加 ?（可选链）
  return <div>{project?.name}</div>;
};
```

### `useSuspenseQuery`（推荐用法）

把**加载中**和**报错**的处理逻辑，甩给外层的 `<Suspense>` 和 `<ErrorBoundary>` 来负责。
组件内部只要渲染到 `return`，数据就**一定已经拿到了**，不需要任何判断：

```tsx
import { useSuspenseQuery } from "@tanstack/react-query";

const ProjectView = () => {
  // 不需要判断 isLoading / isError
  // project 类型绝对有值，不需要 project?.name
  const { data: project } = useSuspenseQuery(...);

  return <div>{project.name}</div>;
};
```

加载动画写在外层：

```tsx
<Suspense fallback={<div>加载中...</div>}>
  <ProjectView />
</Suspense>
```

### 对比总结

| | `useQuery` | `useSuspenseQuery` |
|---|---|---|
| 加载状态处理 | 手动写 `if (isLoading)` | 交给外层 `<Suspense>` |
| 错误处理 | 手动写 `if (isError)` | 交给外层 `<ErrorBoundary>` |
| 数据类型 | 可能为 `undefined` | 绝对有值 |
| 代码量 | 多 | 少，更干净 |

---

## 2. `queryOptions` 不能直接解构 `data`

### 错误写法

```typescript
// ❌ queryOptions() 返回的是"配置对象"，不是数据本身！
const { data: project } = trpc.project.getOne.queryOptions({ id: projectId });
```

`queryOptions()` 的作用是返回一个包含请求配置的**配置对象**（比如请求路径、请求函数等），它**不会发起真正的请求**，所以它身上没有 `data`。

### 正确写法

```typescript
// ✅ 把 queryOptions() 的返回值传给 useQuery，才会真正发起请求
import { useQuery } from "@tanstack/react-query";

const { data: project } = useQuery(trpc.project.getOne.queryOptions({ id: projectId }));
```

---

## 3. `HydrationBoundary` + `dehydrate`（SSR 预取数据）

### 为什么需要它？

在 Next.js 这样的服务端渲染框架中：
- 服务器可以提前把数据取好，一起附在 HTML 里发给浏览器。
- 浏览器收到数据后，客户端组件直接从缓存读取，**无需再发一次请求**，避免白屏/Loading 闪烁。

### 用"便当盒"理解三个步骤

```
服务器（厨房）                         客户端（餐桌）
    │                                      │
    ├─ prefetchQuery()   ← 做菜            │
    │                                      │
    ├─ dehydrate()       ← 装便当          │
    │                                      │
    └──────── HTML + 便当数据 ────────────►│
                                           │
                                   HydrationBoundary
                                   ← 打开便当，数据还原进缓存
                                           │
                                   useQuery / useSuspenseQuery
                                   ← 直接读缓存，无需再请求 ✅
```

### 完整代码示例

**服务端（`page.tsx`）**

```tsx
// 1. 在服务器上提前把数据取好
const queryClient = new QueryClient();
await queryClient.prefetchQuery(
  trpc.project.getOne.queryOptions({ id: projectId })
);

return (
  // 2. 用 dehydrate() 把数据序列化，通过 HydrationBoundary 传给客户端
  <HydrationBoundary state={dehydrate(queryClient)}>
    <ProjectView projectId={projectId} />
  </HydrationBoundary>
);
```

**客户端（`ProjectView.tsx`）**

```tsx
// 3. 客户端组件直接读缓存，不会白屏
const { data: project } = useSuspenseQuery(
  trpc.project.getOne.queryOptions({ id: projectId })
);
```

### 效果对比

| | 不用 HydrationBoundary | 用 HydrationBoundary |
|---|---|---|
| 页面初始状态 | 先白屏/显示 Loading | 直接有数据，无白屏 |
| 客户端请求次数 | 重新发一次请求 | 复用服务器数据，不再请求 |
| 用户体验 | 一般 | 更快、更流畅 |

---

## 4. tRPC 过程函数（Procedure）常见坑

### `.query()` / `.mutation()` 参数必须解构

tRPC 传递给回调函数的是一个**大对象**，里面包含了 `ctx`（上下文）和 `input`（你的参数）等属性。

```typescript
// ❌ 错误：这里的 input 其实是包含 ctx 和 input 的大对象
.query(async (input) => {
  input.projectId // 找不到，因为 input 是大对象，不是你传的参数
})

// ✅ 正确：解构出真正的 input
.query(async ({ input }) => {
  input.projectId // 这才是你传进来的参数 ✅
})
```

### 从 `ctx` 获取用户 ID

```typescript
// ✅ 正确：同时解构 ctx 和 input
.mutation(async ({ ctx, input }) => {
  const userId = ctx.userID ?? "default-user-id";
  // ...
})
```
