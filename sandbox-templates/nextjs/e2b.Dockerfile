# Sparksite 版：对齐项目技术栈（Next.js 16.2.12 + Tailwind v4 + shadcn 4.16.0 base-nova + Bun）
# 对应 docs/e2b Templates 配置.md「方式二：CLI + Dockerfile」
FROM node:24-slim

# 安装 curl —— 供模板构建时的就绪检测（compile_page.sh 轮询 3000 端口）
RUN apt-get update && apt-get install -y curl && apt-get clean && rm -rf /var/lib/apt/lists/*

# 安装 Bun —— 项目用 bun 管理依赖（bun.lock），沙箱内保持一致
RUN npm install -g bun

COPY compile_page.sh /compile_page.sh
RUN chmod +x /compile_page.sh

# 构建目录
WORKDIR /home/user/nextjs-app

# 与项目一致的 Next.js 版本：16.2.12；显式指定 src/ 目录 + Tailwind v4 + App Router + @/* 别名
# --use-bun：用 Bun 安装依赖并生成 bun.lock，与项目一致
RUN npx --yes create-next-app@16.2.12 . --yes \
    --typescript \
    --tailwind \
    --eslint \
    --app \
    --src-dir \
    --import-alias "@/*" \
    --use-bun

# 与项目一致的 shadcn CLI：4.16.0
# --defaults = --template=next --preset=base-nova，生成 components.json 的 style 与项目一致
RUN npx --yes shadcn@4.16.0 init --yes --defaults --force
# 预装全部 shadcn 组件，agent 写页面时直接可用
RUN npx --yes shadcn@4.16.0 add --all --yes

# 把应用从 nextjs-app 子目录挪到 /home/user（E2B 沙箱默认用户工作区）
# 注意：mv 会删掉当前 WORKDIR（nextjs-app），后续命令必须合并在同一 RUN 内，否则新 RUN 会因 cwd 不存在而失败
# E2B 模板默认以非 root 用户 "user" 运行并拍快照；构建期以 root 产生的文件必须转属，否则 next dev 无法写 .next 缓存
RUN mv /home/user/nextjs-app/* /home/user/ && rm -rf /home/user/nextjs-app && chown -R user:user /home/user
# finalize 配置脚本会继承最后一个 WORKDIR；mv 删掉了 nextjs-app，必须指回存在的目录，否则构建在 finalize 阶段失败
WORKDIR /home/user
