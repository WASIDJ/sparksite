# sparksite 开发命令
# 用法:
#   make dev      启动 Next.js dev server (bun run dev)
#   make inngest  启动 Inngest Dev Server (UI: http://localhost:8288)
#   make dev-all  同时启动两者（Ctrl-C 一起退出）
#
# 注意: 文件名是 MAKEFILE（全大写），默认的 make 不会自动识别它，
#       请使用 `make -f MAKEFILE <target>` 调用。

.DEFAULT_GOAL := help

.PHONY: help dev inngest dev-all studio generate

help:
	@echo "可用目标:"
	@echo "  make dev       启动 Next.js dev server (http://localhost:3000)"
	@echo "  make inngest   启动 Inngest Dev Server (http://localhost:8288)"
	@echo "  make studio    启动 Prisma Studio (http://localhost:51212)"
	@echo "  make generate  生成 Prisma Client 类型"
	@echo "  make dev-all   同时启动两者，Ctrl-C 一并退出"

# Next.js dev server
dev:
	bun run dev

# Inngest Dev Server，同步 Next.js 上的 /api/inngest serve 路由
inngest:
	inngest dev -u http://localhost:3000/api/inngest

# Prisma Studio，可视化浏览数据库 (http://localhost:51212)
studio:
	bunx prisma studio

# 并行启动 dev + inngest，Ctrl-C 同时终止两者
dev-all:
	@trap 'kill 0' EXIT; \
	bun run dev & \
	inngest dev -u http://localhost:3000/api/inngest

# 生成 Prisma Client 类型
generate:
	npx prisma generate
