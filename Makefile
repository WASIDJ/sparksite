# sparksite 开发辅助 Makefile
# 用法:
#   make dev       启动 Next.js dev server (http://localhost:3000)
#   make inngest   启动 Inngest Dev Server (http://localhost:8288)
#   make dev-all   同时启动 Next.js + Inngest (按 Ctrl-C 干净退出)
#   make all-dev   dev-all 的别名
#   make stop      清理 3000 和 8288 端口上的旧服务进程
#   make studio    启动 Prisma Studio (http://localhost:51212)
#   make generate  生成 Prisma Client 类型

.DEFAULT_GOAL := help

INNGEST_CMD := $(shell command -v inngest 2>/dev/null || echo "bunx inngest-cli")

.PHONY: help dev inngest dev-all all-dev stop studio generate

help:
	@echo "可用目标:"
	@echo "  make dev-all (或 make all-dev)  启动 Next.js + Inngest Dev Server (推荐)"
	@echo "  make dev                       启动 Next.js dev server (http://localhost:3000)"
	@echo "  make inngest                   启动 Inngest Dev Server (http://localhost:8288)"
	@echo "  make stop                      强行停止 3000 和 8288 端口上的残留进程"
	@echo "  make studio                    启动 Prisma Studio (http://localhost:51212)"
	@echo "  make generate                  生成 Prisma Client 类型"

# Next.js dev server
dev:
	bun run dev

# Inngest Dev Server，同步 Next.js 上的 /api/inngest serve 路由
inngest:
	$(INNGEST_CMD) dev -u http://localhost:3000/api/inngest

# 清理占用 3000 和 8288 端口的旧进程
stop:
	@echo "🧹 清理端口 3000 与 8288 上的旧服务进程..."
	@-PIDS=$$(lsof -ti :3000 -sTCP:LISTEN 2>/dev/null); if [ -n "$$PIDS" ]; then kill -9 $$PIDS 2>/dev/null || true; fi
	@-PIDS=$$(lsof -ti :8288 -sTCP:LISTEN 2>/dev/null); if [ -n "$$PIDS" ]; then kill -9 $$PIDS 2>/dev/null || true; fi
	@echo "✨ 端口已清理。"

# 并行启动 dev + inngest，按 Ctrl-C 时优雅清理所有子进程
dev-all: stop
	@echo "🚀 启动 Next.js dev server 与 Inngest Dev Server..."
	@trap 'echo "\n🛑 正在停止所有开发服务..."; kill 0 2>/dev/null' EXIT INT TERM; \
	bun run dev & \
	NEXT_PID=$$!; \
	echo "⏳ 等待 Next.js 服务在 http://localhost:3000/api/inngest 就绪..."; \
	while ! curl -s http://localhost:3000/api/inngest >/dev/null 2>&1; do \
		if ! kill -0 $$NEXT_PID 2>/dev/null; then \
			echo "❌ Next.js 服务启动失败！"; \
			exit 1; \
		fi; \
		sleep 1; \
	done; \
	echo "✅ Next.js 已就绪！正在启动 Inngest Dev Server..."; \
	echo "📌 Inngest Dashboard: http://localhost:8288"; \
	echo "📌 App Endpoint:  http://localhost:3000/api/inngest"; \
	$(INNGEST_CMD) dev -u http://localhost:3000/api/inngest

all-dev: dev-all

# Prisma Studio，可视化浏览数据库 (http://localhost:51212)
studio:
	bunx prisma studio

# 生成 Prisma Client 类型
generate:
	npx prisma generate
