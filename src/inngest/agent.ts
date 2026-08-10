import {
  createAgent,
  createNetwork,
  createTool,
  type Message,
  type TextMessage,
} from "@inngest/agent-kit";
// 注意：deepseek 从 @inngest/ai 导入，agent-kit 顶层只 re-export openai/anthropic/gemini/grok
// 版本必须与 agent-kit 内嵌的 @inngest/ai (0.1.6) 对齐，否则会因双份包导致类型冲突
import { deepseek } from "@inngest/ai";
import { exec } from "node:child_process";
import { promisify } from "node:util";
import { readFile, writeFile, readdir } from "node:fs/promises";
import { z } from "zod";
import { inngest } from "./client";

// 结构与 src/inngest/functions.ts 保持一致：
// 1. 模块顶层只做声明（Agent / Network / 工具 / 工具函数），不执行任何调用
// 2. 导出 inngest.createFunction，实际调用包在 step.run 里

const execAsync = promisify(exec);

/**
 * DeepSeek 当前 API 模型（api-docs.deepseek.com）：
 * - deepseek-v4-flash: DeepSeek-V4-Flash-0731（快速/便宜）
 * - deepseek-v4-pro:    DeepSeek-V4-Pro（最强，1M 上下文，默认思考模式）
 * deepseek() 助手默认请求 https://api.deepseek.com/v1/，且自动读取 DEEPSEEK_API_KEY
 */

// Code Agent：通过工具执行 shell 命令、读写文件
export const codeAgent = createAgent({
  name: "code-agent",
  system:
    "You are a coding agent working in the 'sparksite' repository. " +
    "You have access to shell commands and the file system:\n" +
    "1. Use 'list_files' and 'read_file' to explore code before making changes.\n" +
    "2. Use 'run_command' to execute shell commands (e.g. run tests, git status).\n" +
    "3. Use 'write_file' to create or modify files.\n" +
    "4. Always verify your changes, e.g. by running tests or type checking.\n" +
    "When the user asks a question in Chinese, answer in Chinese.",
  model: deepseek({
    model: "deepseek-v4-flash",
  }), // 自动用 DEEPSEEK_API_KEY
  tools: [
    createTool({
      name: "run_command",
      description:
        "Execute a shell command in the repository. Returns stdout, stderr and exit code.",
      parameters: z.object({
        command: z.string().describe("The shell command to run"),
      }),
      handler: async ({ command }) => {
        try {
          const { stdout, stderr } = await execAsync(command, {
            cwd: process.cwd(),
            timeout: 60_000,
          });
          return { exitCode: 0, stdout, stderr };
        } catch (err) {
          const e = err as {
            stdout?: string;
            stderr?: string;
            code?: number | string;
          };
          return {
            exitCode: typeof e.code === "number" ? e.code : 1,
            stdout: e.stdout ?? "",
            stderr: e.stderr ?? String(err),
          };
        }
      },
    }),
    createTool({
      name: "read_file",
      description: "Read the contents of a file (UTF-8).",
      parameters: z.object({
        path: z.string().describe("Absolute or repo-relative path to the file"),
      }),
      handler: async ({ path }) => {
        try {
          const content = await readFile(path, "utf-8");
          return { ok: true, content };
        } catch (err) {
          return { ok: false, error: String(err) };
        }
      },
    }),
    createTool({
      name: "write_file",
      description: "Create or overwrite a file with the given content (UTF-8).",
      parameters: z.object({
        path: z.string().describe("Absolute or repo-relative path to the file"),
        content: z.string().describe("The full file content to write"),
      }),
      handler: async ({ path, content }) => {
        try {
          await writeFile(path, content, "utf-8");
          return { ok: true };
        } catch (err) {
          return { ok: false, error: String(err) };
        }
      },
    }),
    createTool({
      name: "list_files",
      description: "List entries in a directory (default: repository root).",
      parameters: z.object({
        path: z.string().optional().describe("Directory to list"),
      }),
      handler: async ({ path }) => {
        try {
          const entries = await readdir(path ?? ".", { withFileTypes: true });
          return {
            ok: true,
            entries: entries.map(
              (e) => `${e.isDirectory() ? "dir " : "file"} ${e.name}`,
            ),
          };
        } catch (err) {
          return { ok: false, error: String(err) };
        }
      },
    }),
  ],
});

// 网络：默认模型给未指定 model 的 Agent 使用
// 注意：不要用默认的 LLM 路由 Agent —— DeepSeek V4 思考模式不支持 tool_choice，
// 默认路由器会用它选 Agent 导致报错。单个 Agent 用代码路由即可。
export const codeNetwork = createNetwork({
  name: "code-network",
  agents: [codeAgent],
  defaultModel: deepseek({
    model: "deepseek-v4-pro",
    defaultParameters: {
      temperature: 0.3,
    },
  }),
  router: ({ network }) => {
    // 第一次路由到 codeAgent，跑完即停
    if (network.state.results.length === 0) return codeAgent;
    return undefined;
  },
});

// AgentResult.output 是 Message[]，从中提取纯文本
function extractText(output: Message[]): string {
  return output
    .filter((m): m is TextMessage => m.type === "text")
    .map((m) =>
      typeof m.content === "string"
        ? m.content
        : m.content.map((c) => c.text).join(""),
    )
    .join("\n");
}

// Inngest 函数：事件驱动调用 Code Agent
// 触发事件:
// - app/code.task:       { id: string, task: string }
// - app/summary.requested: { text: string }（兼容旧 summary 入口）
export const processCodeTask = inngest.createFunction(
  {
    id: "process-code-task",
    triggers: [{ event: "app/code.task" }, { event: "app/summary.requested" }],
  },
  async ({ event, step }) => {
    // Agent 调用必须包在 step.run 里：失败可重试、结果可被 Inngest 持久化
    const { output } = await step.run("run-code-agent", async () => {
      // 兼容两种事件的数据结构：code.task 用 task，summary.requested 用 text
      const task = event.data.task ?? event.data.text;
      return await codeAgent.run(task);
    });

    return {
      id: event.data.id ?? null,
      output: extractText(output),
    };
  },
);
