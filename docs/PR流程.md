# Pull Request 完整流程

本仓库的 PR 全流程指南：从本地建分支、推送，到 GitHub 网页或 `gh` CLI 发起 PR、Review、合并与清理。
CLI 一键合并的进阶玩法见 [gh偷懒.md](./gh偷懒.md)。

## 📌 前置约定

- 默认目标分支（base）：`main`
- 提交信息遵循 `.github/commit-template` 模板：`<type>(<scope>): <summary>` + Why / What / Test / Impact / Ref
- 发起 PR 前先确认本地分支已推送且无未提交改动

## 🔄 全流程总览

```mermaid
flowchart LR
    A[1. 建分支] --> B[2. 开发 & 提交]
    B --> C[3. 推送 push]
    C --> D[4. 发起 PR]
    D --> E[5. Review / 评论]
    E --> F{6. 修改?}
    F -- 是 --> B
    F -- 否 --> G[7. 合并到 main]
    G --> H[8. 清理分支 & 同步本地]
```

---

## 🖥️ 网页版流程（GitHub 界面）

### 1. 本地建分支并推送
```bash
git checkout -b <分支名>        # 例如: git checkout -b feat/add-agent
# ... 开发 + git commit ...
git push -u origin <分支名>     # -u 绑定上游，之后只需 git push
```

### 2. 找到"发起 PR"入口（两种方式）
- **方式一（推荐）**：push 成功后 GitHub **仓库首页顶部会弹出黄色横幅 "Compare & pull request"**，点击即可。
  > 注意：横幅出现在仓库首页，与"当前登录在哪个分支"无关——GitHub 网页没有"当前分支"概念，你登录后看到的是默认分支（main）的内容，横幅照常显示。
- **方式二（手动）**：进入 **Pull requests 标签页 → 右侧 New pull request 按钮**。

### 3. 选择比较分支（最容易搞反的一步）
```
base: main   ← 合并的【目标】（你的代码最终进 main）
compare: <你的分支>  ← 合并的【来源】
```
确认页面顶部显示 **`main ← <你的分支>`** 方向正确、可自动合并后再继续。

### 4. 填写 Title 与 Description
- **Title**：一句话说明改动（建议直接用 commit summary，如 `feat(inngest): add code agent`）
- **Description**：说明为什么改、改了什么、怎么验证。可参考本仓库 commit 模板的 Why / What / Test / Impact 结构
- 创建后 PR 右上角会显示可合并状态（`This branch has no conflicts` / 冲突提示）

### 5. Review 与评论
- 别人会在 PR 页面评论区、代码行内（Files changed）发表评论
- 可以 @ 指定人 review，或左侧 Assignees / Reviewers 添加
- **收到修改意见 → 在本地分支继续 commit + push，PR 会自动更新**（无需重新发起）

### 6. 合并（Merge pull request 按钮）
三种策略（按钮上的下拉箭头选择）：

| 策略                 | 历史形态                    | 适用                  |
| -------------------- | --------------------------- | --------------------- |
| **Merge commit**     | 保留全部提交 + 一个合并节点 | 想完整保留开发过程    |
| **Squash and merge** | 压成一个干净提交            | ⭐ 推荐，main 历史整洁 |
| **Rebase and merge** | 提交线性排列，无合并节点    | 想要直线历史          |

合并前通常还要满足：**CI 检查通过（绿）** + **Review 通过（团队规范决定是否需要 approve）**。

### 7. 合并后清理
```bash
git checkout main
git pull
git branch -d <分支名>     # 本地删分支（-D 强制删未合并的）
# 远端分支合并时勾选 "Delete branch" 即自动删除
```

---

## ⌨️ gh CLI 版流程（不开网页）

对应文档：[gh偷懒.md](./gh偷懒.md)

```bash
# 1. 确认状态（避免重复 PR / 漏提交）
git status -sb
git log --oneline main..HEAD        # 看领先 main 哪些提交
gh pr list                          # 确认没有已存在的 PR

# 2. 推送 + 发起 PR
git push -u origin HEAD
gh pr create --base main --head <分支名> \
  --title "<标题>" --body-file /tmp/pr-body.md

# 3. 查看 / 评论
gh pr view <编号> --json title,state,baseRefName,headRefName,url
gh pr comment <编号> --body "review 意见"

# 4. 合并（gh 支持三种策略，与网页版一一对应）

# 策略一：squash 压成一个提交（推荐，main 历史整洁）
gh pr merge <编号> --squash

# 策略二：rebase 线性排列提交，无合并节点
gh pr merge <编号> --rebase

# 策略三：merge 标准合并，保留全部提交 + 合并节点
gh pr merge <编号> --merge

# 追加 --delete-branch 会在合并成功后同时删除远端+本地分支（可选！）
# 不想删分支就省略它，分支原样保留，之后还能继续 push 开发
gh pr merge <编号> --squash --delete-branch
```

### gh 三种合并策略对比

| 命令       | 历史形态                | 与网页版对应     | 适用场景               |
| ---------- | ----------------------- | ---------------- | ---------------------- |
| `--squash` | 压缩成一个干净提交      | Squash and merge | ⭐ 推荐，main 历史整洁  |
| `--rebase` | 提交线性排列、无分叉    | Rebase and merge | 想要直线历史，且冲突少 |
| `--merge`  | 保留全部提交 + 合并节点 | Merge commit     | 想完整保留开发过程     |

> **rebase 注意**：`--rebase` 会把你分支上的提交逐个重放到 main 顶端，遇到冲突需要先解决（`git rebase main` + 手动改 + `git push --force-with-lease`）；提交多且乱时优先用 `--squash`。

> **--delete-branch 是可选的**：想留分支做后续开发/对比，就不加；想保持仓库整洁再加。若只删远端不删本地，可之后手动 `git branch -d <分支名>`。

> 💡 **经验教训**：`gh pr create --body` 用 shell heredoc 嵌套多层引号容易报 `unexpected EOF`，**一律先写临时文件再 `--body-file`**（评论同理用 `--body-file`）。

---

## ⚠️ 常见问题

| 问题                                        | 处理                                                                                                     |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `Export XXX doesn't exist in target module` | 先 `grep` 确认文件导出名与 import 一致；一致仍报错则 `rm -rf .next` 重启 dev（Turbopack 缓存了旧模块图） |
| 忘记 push 就点合并                          | 远端没这个分支，PR 创建不成功；先 `git push -u origin <分支名>`                                          |
| base / compare 选反                         | 页面预览应显示 `main ← <你的分支>`；选反会看到反向的乱 diff                                              |
| 合并后本地分支还在                          | `git branch -d <分支名>`（`-d` 仅允许删已合并分支，安全；`-D` 强制删）                                   |
| rebase 合并遇到冲突                         | 本地 `git rebase main` 手动解决冲突 → `git push --force-with-lease`（⚠️ 不要用 `--force`）                |
| 合并了但不想删分支                          | 不加 `--delete-branch` 即可；分支保留，仍可继续 push 开发                                                |
| push 时发现上游未绑定                       | `git push -u origin HEAD` 绑定当前分支                                                                   |
| 提交信息不合模板                            | 参照 `.github/commit-template` 重写；已提交可用 `git commit --amend`                                     |

---

## 📝 本仓库实操速查（以 AI-JOBS 为例）

```
1. git status -sb                    → ## AI-JOBS...origin/AI-JOBS（已推送、无 ahead/behind）
2. git log --oneline main..AI-JOBS   → 2 个提交待合并
3. gh pr create --base main --head AI-JOBS --title "..." --body-file /tmp/pr-body.md
4. gh pr comment 3 --body-file /tmp/pr-comment.md
5. gh pr view 3 --json state,url
6. review 通过后合并（三选一，按需追加 --delete-branch）：
   gh pr merge 3 --squash            # 推荐：压成一个提交（保留分支）
   gh pr merge 3 --rebase            # 线性历史
   gh pr merge 3 --merge             # 标准合并
   gh pr merge 3 --squash --delete-branch   # 合并后顺手删分支
```
