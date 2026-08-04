# GitHub CLI (gh) 偷懒终极指南

这份文档记录了如何使用 `gh`（GitHub CLI）在终端内不打开网页，就能快速完成从推送分支、创建 Pull Request 到合并以及本地清理的整套流程。

## 🔄 核心工作流图解

使用 Mermaid 流程图直观展示整个「偷懒」自动化发版生命周期：

```mermaid
sequenceDiagram
    participant L as 本地环境 (Local)
    participant R as 远端仓库 (Remote)
    participant PR as GitHub PR

    Note over L: 1. 完成开发 & commit
    L->>R: git push -u origin HEAD
    Note right of L: 推送当前分支
    L->>PR: gh pr create --fill
    Note right of L: 自动提取 commit 信息建 PR
    
    Note over PR: GitHub Actions 跑测试等
    
    L->>PR: gh pr merge --squash --delete-branch
    Note right of L: 确认无误，终端触发合并
    PR->>R: Squash 合并到 main
    PR-->>R: 删除远端特性分支
    
    Note over L: 2. 本地清理
    L->>L: git checkout main
    L->>R: git pull
    Note left of R: 获取最新的 main 分支
    R-->>L: 拉取成功
    L->>L: git branch -d <branch_name>
    Note left of L: 删除本地已废弃分支
```

---

## 🛠️ 标准流水线操作指南

假设你在你的特性分支（例如 `feature/awesome`）上刚刚完成开发并 `commit`。

### 1. 一键推送并创建 PR
```bash
# 1. 将当前分支推送到远端，并绑定上游
git push -u origin HEAD

# 2. 使用 gh 快速创建 PR (无需打开浏览器)
# --fill 会自动读取你的 commit 标题和内容填入 PR
gh pr create --fill
```

### 2. 快速合并 PR (三种策略)

使用 `gh pr merge` 时，GitHub 提供了三种常见的合并策略。你可以根据团队规范或个人喜好选择参数：

#### 策略一：`--squash` (压缩合并，最推荐 ⭐)
```bash
gh pr merge --squash --delete-branch
```
- **原理解释**：把你在开发分支上的所有零碎 commits (比如 `fix typo`, `update ui`, `test again`) 像揉面团一样**压缩成一个全新的、干净的 commit**，然后挂到 `main` 分支上。
- **优点**：主分支的提交历史会非常干净，每个 commit 代表一个完整的 Feature 或 Bugfix。
- **缺点**：丢失了你在开发分支上详细的过程记录。

#### 策略二：`--rebase` (变基合并)
```bash
gh pr merge --rebase --delete-branch
```
- **原理解释**：不产生专门的“合并节点(Merge Commit)”，而是把开发分支上的所有 commit 摘下来，排成一条直线“嫁接”到 `main` 分支的最顶端。
- **优点**：历史记录变成了一条完美的直线，没有任何分叉，且保留了所有的详细 commit。
- **缺点**：如果开发分支 commit 比较杂乱，也会原封不动污染主分支。发生冲突时解决起来相对复杂。

#### 策略三：`--merge` (标准合并)
```bash
gh pr merge --merge --delete-branch
```
- **原理解释**：原汁原味的 Git Merge。保留开发分支的所有 commit，并且额外生成一个“Merge pull request #xxx”的提交节点，将两条线连接起来。
- **优点**：绝对忠实地记录了代码的合并历史，知道这个功能是啥时候开分支、啥时候并入的。
- **缺点**：分支线容易变成“地铁线路图”，当多人协作时历史网络会非常复杂。

> 💡 **附注**：`--delete-branch` 参数是为了在合并成功后，顺手把 GitHub 远端那个没用的特性分支删掉，保持仓库整洁。

### 3. 切回主分支并更新本地环境
PR 合并后，远端的 `main` 分支已经更新，最后一步是同步本地环境并清理：
```bash
# 切回主分支并拉取最新代码
git checkout main
git pull

# 删除本地的开发分支 (因为它已经合并完毕了)
git branch -d feature/awesome
```

---

## 🚀 终极“偷懒”配置 (Alias)

```mermaid
graph TD
    A[执行 ghip 别名] --> B(git push 远端)
    B --> C(gh pr create 自动建单)
    C --> D(gh pr merge 自动合并删枝)
    D --> E{全自动完成发版!}
    
    style A fill:#f9f,stroke:#333,stroke-width:2px
    style E fill:#bbf,stroke:#333,stroke-width:2px
```

如果你觉得每次敲这几行太麻烦，可以在你的 `~/.zshrc` 或 `~/.bashrc` 中配置别名（Alias），实现一行命令自动完成 **“推送 -> 提PR -> 自动合并”**：

```bash
# 在终端配置这个 Alias (默认使用 squash 策略)
alias ghip="git push -u origin HEAD && gh pr create --fill && gh pr merge --squash --delete-branch"
```

以后你在开发分支上 commit 完，只需要在终端输入 `ghip`，GitHub CLI 就会瞬间帮你跑完这整套发版合并流程！

> **⚠️ 注意**：这种自动化流程适合**个人项目**或者**完全信任自己代码**的场景。在多人团队协作中，建议还是只用 `gh pr create --fill` 提 PR，把 merge 的操作交给团队去 Code Review 后进行。