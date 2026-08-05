#!/bin/bash

# 此脚本在模板构建结束时执行（start command）
# 目标：让 Next.js dev server (1) 处于运行状态 (2) `/` 首页已完成编译
# Next 16 默认使用 Turbopack，直接 `next dev` 即可（--turbopack 参数已移除）

function ping_server() {
	counter=0
	response=$(curl -s -o /dev/null -w "%{http_code}" "http://localhost:3000")
	while [[ ${response} -ne 200 ]]; do
		let counter++
		if ((counter % 20 == 0)); then
			echo "Waiting for server to start..."
			sleep 0.1
		fi

		response=$(curl -s -o /dev/null -w "%{http_code}" "http://localhost:3000")
	done
}

ping_server &
cd /home/user && npx next dev
