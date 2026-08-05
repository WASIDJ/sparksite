# E2B Templates 配置指南

> 调研日期：2026-08-05 ｜环境：macOS（Homebrew E2B CLI 2.16.0 + 项目内 npm SDK `e2b@2.38.0`）｜账户状态：已登录 <qaqnoname@163.com>，项目 "Fu's Project"（eb78e85c-392f-4e51-bf2d-20985856d29d）｜结论状态：已验证（CLI/SDK API 均在本机实测确认）

## 一句话结论

**Template（模板）是预配置好的沙箱镜像**：定义基础镜像、环境变量、要复制的文件、要执行的命令，以及一个“启动进程”。构建完成后，`Sandbox.create("模板名")` 几秒内就能拉起一个**进程已经跑起来**的沙箱。已在本项目落地验证：`sparksite-nextjs-test` / `sparksite-nextjs-test-2` 两个模板构建成功，从模板创建沙箱后 `localhost:3000` 直接返回 200（dev server 已随快照运行）。

## 当前环境状态

| 组件 | 版本 | 状态 |
| --- | --- | --- |
| Homebrew E2B CLI（`/opt/homebrew/bin/e2b`） | 2.16.0 | 已登录：<qaqnoname@163.com> / Fu's Project |
| npm SDK（项目 `node_modules/e2b`） | 2.38.0 | `Template()` builder 与 `Template.build()` 已确认存在 |
| `e2b template list` | — | **3 个模板：`sparksite-nextjs-test`（Private）、`sparksite-nextjs-test-1`（Private）、`sparksite-nextjs-test-2`（**Public**，已发布）** |

## 两种定义模板的方式

E2B 官方推荐 **Template SDK**（不用 Dockerfile、不用配置文件）；CLI 的 Dockerfile 方式适合已有 Dockerfile 或快速试用。

| 方式 | 需要什么文件 | 构建命令 | 适合场景 |
| --- | --- | --- | --- |
| **Template SDK（推荐）** | `template.ts` + `build.ts` | `bunx tsx build.ts` | 新项目、需要“启动进程快照”、想用代码管理模板 |
| **CLI + Dockerfile** | `e2b.Dockerfile`（或 `Dockerfile`） | `e2b template create <name>` | 已有 Dockerfile、命令行快速验证 |

## 方式一：Template SDK（推荐）

### 1. 安装依赖（在项目里）

```bash
bun add e2b dotenv
bun add -d tsx typescript
```

根目录 `.env` 中已有或新增：

```dotenv
E2B_API_KEY=e2b_***
```

### 2. 定义模板 `template.ts`

```ts
import { Template } from "e2b"

export const template = Template()
  .fromNodeImage("lts")                       // 基础镜像：Node LTS
  .runCmd("mkdir -p /app")                    // 构建时执行的命令
  .setWorkdir("/app")
  .setEnv("NODE_ENV", "production")
  .setStartCmd("npm start", "curl -fsS http://localhost:3000/health")
```

### 3. 构建脚本 `build.ts`

```ts
import "dotenv/config"
import { Template, defaultBuildLogger } from "e2b"
import { template } from "./template"

await Template.build(template, {
  alias: "sparksite-agent-v1",  // 之后 Sandbox.create 用的名字
  cpuCount: 2,
  memoryMB: 1024,
  onBuildLogs: defaultBuildLogger(),
})
```

### 4. 构建

```bash
bunx tsx build.ts
```

### 5. 用模板创建沙箱

```ts
import { Sandbox } from "e2b"

const sandbox = await Sandbox.create("sparksite-agent-v1")
// 直接可用：启动进程已就绪，无需等待
```

## 方式二：CLI + Dockerfile

### 1. 编写 `e2b.Dockerfile`（项目根目录）

```dockerfile
FROM node:22-bookworm

WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .

CMD ["npm", "start"]
```

### 2. 直接构建为模板

```bash
e2b template create sparksite-agent-v1 \
  --cmd "npm start" \
  --ready-cmd "curl -fsS http://localhost:3000/health" \
  --cpu-count 2 \
  --memory-mb 1024
```

### 3. CLI 参数说明（本机 `e2b template create --help` 实测）

| 参数 | 说明 | 默认值 |
| --- | --- | --- |
| `<template-name>` | 模板名：**必须小写**，只能含字母、数字、`-`、`_` | 必填 |
| `-p, --path <dir>` | 命令执行的根目录 | 当前目录 |
| `-d, --dockerfile <file>` | 指定 Dockerfile 路径 | 自动找 `e2b.Dockerfile` 或 `Dockerfile` |
| `-c, --cmd <cmd>` | 沙箱启动时执行的命令 | — |
| `--ready-cmd <cmd>` | 就绪检测命令，**必须最终 exit 0** | — |
| `--cpu-count <n>` | 沙箱 vCPU 数 | `2` |
| `--memory-mb <n>` | 沙箱内存（MB），**必须是偶数** | `1024` |
| `--no-cache` | 跳过构建缓存 | 关闭 |

### 构建踩坑（本机实测 2026-08-05）

1. **不要用 `e2b template build`（v1）**，用 `e2b template create`（v2）。
2. **Dockerfile 里删掉 WORKDIR 目录会炸**：E2B 的 finalize 配置脚本会继承 Dockerfile **最后一个 `WORKDIR`**。若某条 `RUN mv ... && rm -rf` 把当前 WORKDIR 删了，构建会在 finalize 阶段失败（有时报 generic 的 “An internal error occurred”，有时报 `cwd ... does not exist`）。修复：删除目录后补一条 `WORKDIR` 指向存在的目录（如 `WORKDIR /home/user`）。
3. **文件属主**：E2B 模板默认以非 root 用户 `user` 运行并拍快照，构建期 root 产生的文件需转属（`chown -R user:user`），否则启动命令写缓存会权限失败。且该 chown 必须与 mv 合并进**同一条 RUN**（否则新 RUN 的 cwd 已是删除的目录）。
4. **Dockerfile 无 `CMD` 时**：`e2b template create` 必须显式传 `--cmd`（和 `--ready-cmd`），否则模板没有启动进程可快照。
5. **`--cmd` 与 `--ready-cmd` 必须成对提供**：只传一个会报 `Both start and ready commands must be provided`。这是 v2 的硬性校验（启动 → 等就绪 → 拍快照是一套流程）。
6. **`--cmd` 要写完整路径**：如 `bash /compile_page.sh`。脚本被 `COPY` 到 `/` 根目录，裸写 `compile_page.sh` 不在 PATH 里会找不到。
7. **Dockerfile 不执行启动命令**：Dockerfile 只负责“造文件系统”（apt/pip/依赖/源码），**启动命令由 E2B 在构建末尾的 finalize 阶段执行**（通过 `--cmd`/`--ready-cmd` 或 SDK `setStartCmd()` 传入，写在 Dockerfile 的 `CMD` 里无效）。

## 模板管理命令

```bash
e2b auth login            # 浏览器 OAuth 登录（本机已登录）
e2b auth info             # 查看当前用户与项目
e2b template list         # 列出模板（含 Access 列：Private/Public）
e2b template create <n>   # 构建/重建模板
e2b template delete <n>   # 删除模板

# 发布 / 撤回（本机实测 2026-08-05）
# 发布 = 模板从 Private 变 Public：任何知道模板名的人都能 Sandbox.create("模板名") 使用
# 注意：用「模板 ID」发布最稳妥（同名重建时 ID 不变，名字也可能撞车）；-y 跳过交互确认
e2b template publish 1xiefkyrt9s0xffasuom -y    # 发布，输出 Published as: fus-project/<名>
e2b template unpublish 1xiefkyrt9s0xffasuom -y  # 撤回，恢复 Private
# 不带 -y 会交互确认；也可用 -s 从交互列表选择
```

## 关键概念：start command 与 ready command

这是模板和普通 Docker 镜像最大的区别：

1. **start command 在"构建结束时"运行**（不是沙箱创建时）。E2B 执行它，然后反复运行 **ready command** 直到 **exit 0**。
2. 就绪后对整个沙箱（**含正在运行的进程**）拍快照。
3. 之后 `Sandbox.create()` 从快照拉起，**进程已经跑着** —— 服务、种子数据库等零启动等待。

```ts
// setStartCmd(启动命令, 就绪命令)：启动进程并等它就绪
.setStartCmd("npm start", "curl -fsS http://localhost:3000/health")

// setReadyCmd(就绪命令)：不启动进程，只控制何时拍快照
// （适用于 runCmd 已起后台进程的情况）
.setReadyCmd("waitForPort(3000)")
```

官方还提供就绪检查辅助函数：`waitForPort`、`waitForURL`、`waitForProcess`、`waitForFile`、`waitForTimeout`。

## 构建限额（Hobby 计划）

| 项目 | Hobby 上限 |
| --- | --- |
| 单次构建时长 | 最长 1 小时 |
| 构建 vCPU | 8 |
| 构建内存 | 8 GB |
| 构建磁盘 | 10 GB |
| 并发构建 | 20 |

模板数量目前无硬性限制（官方提示未来可能按模板存储量收费）；大量相似模板可用 `Template().fromTemplate(...)` 复用共享层，避免重复构建。

## Sparksite 落地建议

1. **模板 `sparksite-agent-v1`**：Node LTS + Bun + 基础 CLI 工具即可；**不要**把仓库、`.env`、数据库连接串写进模板（对应 `docs/e2b Sandbox.md` 第 4 步）。
2. 服务端封装中通过环境变量指定模板：

   ```dotenv
   E2B_TEMPLATE=sparksite-agent-v1
   ```

3. 只在确实需要验证 Dockerfile/Compose 时才做 Docker-in-E2B 模板（官方示例建议至少 2 CPU / 2 GB RAM）。
4. 模板更新：同名重新构建即覆盖（`Template.build` 同 `alias` 或 `e2b template create` 同名）。

## 常见问题

| 现象 | 解释与处理 |
| --- | --- |
| `e2b sandbox list` 显示 `No sandboxes found` | 正常。`sandbox list` 列的是**运行中的沙箱实例**；没有模板就建不了沙箱。先 `e2b template create` / `Template.build` 建模板。 |
| `Both start and ready commands must be provided` | `--cmd` 与 `--ready-cmd` 必须成对提供，只给一个会被拒绝。 |
| 构建失败（finalize 阶段 internal error / `cwd ... does not exist`） | 大概率是 Dockerfile 删除了最后一个 `WORKDIR` 指向的目录，见“构建踩坑”第 2 条。 |
| 模板建好了但 `Sandbox.create` 报模板不存在 | 确认模板名完全一致（大小写敏感），并确认创建沙箱时用的 SDK 账户与 CLI 登录的是同一项目。 |

## 参考资料

### 官方资料

1. [Template Quickstart](https://e2b.dev/docs/template/quickstart) — E2B Docs，访问于 2026-08-05。两种建模板方式、构建脚本、构建限额。
2. [Template: How it works](https://e2b.dev/docs/template/how-it-works) — E2B Docs，访问于 2026-08-05。构建容器 → 文件系统配置 → 快照流程。
3. [Start & ready command](https://e2b.dev/docs/template/start-ready-command) — E2B Docs，访问于 2026-08-05。`setStartCmd`/`setReadyCmd` 语义与就绪检查辅助函数。
4. [Base image](https://e2b.dev/docs/template/base-image) — E2B Docs，访问于 2026-08-05。`fromNodeImage` 等基础镜像。
5. [CLI template reference](https://e2b.dev/docs/sdk-reference/cli/v2.7.2/template) — E2B Docs，访问于 2026-08-05。`template create/list/delete/publish`。
6. [Billing & limits](https://e2b.dev/docs/billing) — E2B Docs，访问于 2026-08-05。套餐与构建/并发限额。

### 本机实测

- `e2b --version` → 2.16.0；`e2b template create --help` 参数表
- `node_modules/e2b/dist/index.d.ts` → `Template()`、`Template.build()`、`fromNodeImage`、`fromTemplate`、`setStartCmd`、`setReadyCmd`、`runCmd`、`setWorkdir`（SDK 2.38.0）
- `e2b auth info` → <qaqnoname@163.com> / Fu's Project
- **构建验证（2026-08-05）**：`sandbox-templates/nextjs/`（Node 24 + Bun + Next 16.2.12 + shadcn 4.16.0）用下述命令构建成功：

  ```bash
  cd sandbox-templates/nextjs
  e2b template create sparksite-nextjs-test-2 \
    --cmd "bash /compile_page.sh" \
    --ready-cmd "curl -fsS http://localhost:3000" \
    --cpu-count 2 --memory-mb 2048
  ```

  创建沙箱验证：`curl localhost:3000` → **HTTP 200**，`/home/user/.next` 已预编译，`kill()` 无遗留。
- **发布/撤回验证（2026-08-05）**：`e2b template publish <模板ID> -y` → `Published as: fus-project/sparksite-nextjs-test-2`，`template list` 的 Access 列变 Public；`e2b template unpublish <模板ID> -y` → 恢复 Private。
