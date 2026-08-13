import {
  createAgent,
  createNetwork,
  createState,
  createTool,
  Message,
  Tool,
} from "@inngest/agent-kit";
import { inngest } from "./client";
import { deepseek } from "@inngest/ai";
import Sandbox from "e2b";
import { getSandbox, parseAgentOutput } from "./utils";
import { z } from "zod";
import { FRAGMENT_TITLE_PROMPT, PROMPT, RESPONSE_PROMPT } from "@/prompt";
import {
  lastAssistantMessageContent,
  resolveAgentOutcome,
} from "@/lib/agent-summary";
import { prisma } from "@/lib/prisma";
import {
  normalizeSandboxFilePath,
  normalizeSandboxFiles,
} from "@/lib/sandbox-files";
import { SANDBOX_TIME_LIMIT } from "./type";
import {
  resolveLanguage,
  withResponseLanguage,
} from "@/lib/i18n/languages";
interface AgentState {
  summary: string;
  lastAssistantText?: string;
  files: { [path: string]: string };
}
export const codeAgentFunction = inngest.createFunction(
  { id: "code-agent-fn", triggers: { event: "codeAgent/run" } },
  async ({ event, step }) => {
    const responseLanguage = resolveLanguage(event.data.language);
    const sandboxId = await step.run("get-sandbox-id", async () => {
      const sandbox = await Sandbox.create("sparksite-nextjs-test-2");
      await sandbox.setTimeout(SANDBOX_TIME_LIMIT);
      return sandbox.sandboxId;
    });
    const prevMessages = await step.run("get-previous-messages", async () => {
      const formattedMessages: Message[] = [];
      const messages = await prisma.message.findMany({
        where: {
          projectId: event.data.projectId,
        },
        orderBy: {
          createdAt: "desc", //TODO: 不知道 llm 理解上下文 的顺序
        },
        take: 5,
      });

      messages.forEach((m) => {
        formattedMessages.push({
          type: "text",
          role: m.role === "ASSISTANT" ? "assistant" : "user",
          content: m.content,
        });
      });

      return formattedMessages.reverse(); // 反转回时间正序
    });

    const state = createState<AgentState>(
      {
        summary: "",
        files: {},
      },
      {
        messages: prevMessages,
      },
    );

    const codeAgent = createAgent<AgentState>({
      name: "code-agent",
      description: "An expert code agent",
      system: PROMPT,
      model: deepseek({ model: "deepseek-v4-flash" }),
      tools: [
        // 运行 bash 命令
        createTool({
          name: "bash",
          description: "Run bash commands",
          parameters: z.object({
            command: z.string().describe("The bash command to run"),
          }),
          handler: async (
            { command },
            { step, network }: Tool.Options<AgentState>,
          ) => {
            const iter = network?.state.results.length ?? 0;
            const safeCmd = command
              .slice(0, 30)
              .replace(/[^a-zA-Z0-9_-]/g, "_");
            const stepId = `bash-${iter}-${safeCmd}`;

            return await step?.run(stepId, async () => {
              const buffers = { stdout: "", stderr: "" };
              try {
                const sandbox = await getSandbox(sandboxId);
                await sandbox.commands.run(command, {
                  onStderr: (data) => {
                    buffers.stderr += data.toString();
                  },
                  onStdout: (data) => {
                    buffers.stdout += data.toString();
                  },
                });
                return buffers.stdout;
              } catch (e) {
                console.error(
                  `Command failed: ${e} \n ${command}\nstdout: ${buffers.stdout}\nstderr: ${buffers.stderr}`,
                );
                return `Command failed: ${e} \n ${command}\nstdout: ${buffers.stdout}\nstderr: ${buffers.stderr}`;
              }
            });
          },
        }),
        // 读取文件
        createTool({
          name: "read",
          description:
            "Read multiple files from the sandbox (UTF-8 text). Returns a map of path -> content, or an error message if any file does not exist.",
          parameters: z.object({
            files: z.array(
              z.string().describe("Absolute path to the file to read"),
            ),
          }),
          handler: async (
            { files },
            { step, network }: Tool.Options<AgentState>,
          ) => {
            if (!files?.length)
              return { ok: false, error: "No files provided" };

            const iter = network?.state.results.length ?? 0;
            const safePath = files[0]
              .slice(-30)
              .replace(/[^a-zA-Z0-9_-]/g, "_");
            const stepId = `read-${iter}-${safePath}`;

            return await step?.run(stepId, async () => {
              const sandbox = await getSandbox(sandboxId);
              const contents: Record<string, string> = {};
              for (const path of files) {
                try {
                  contents[path] = await sandbox.files.read(path);
                } catch (e) {
                  return `Read failed: ${e} \n path: ${path}`;
                }
              }
              return contents;
            });
          },
        }),
        // 写入文件
        createTool({
          name: "write",
          description:
            "Create or overwrite files in the sandbox with the given content (UTF-8).",
          // DeepSeek can omit JSON escaping for quote characters embedded in
          // generated TSX. Limit recovery to this text-heavy tool; executable
          // tool arguments remain strict.
          jsonParsing: { repairUnescapedStringQuotes: true },
          parameters: z.object({
            files: z.array(
              z.object({
                path: z
                  .string()
                  .describe(
                    "Path relative to /home/user for the file to write",
                  ),
                content: z.string().describe("The full file content to write"),
              }),
            ),
          }),
          handler: async (
            { files },
            { step, network }: Tool.Options<AgentState>,
          ) => {
            if (!files?.length)
              return { ok: false, error: "No files provided" };

            const normalizedInputFiles = files.map((file) => ({
              ...file,
              path: normalizeSandboxFilePath(file.path),
            }));
            const invalidFile = normalizedInputFiles.find((file) => !file.path);
            if (invalidFile) {
              return { ok: false, error: "Invalid file path" };
            }

            const iter = network?.state.results.length ?? 0;
            const safePath = normalizedInputFiles[0].path
              .slice(-30)
              .replace(/[^a-zA-Z0-9_-]/g, "_");
            const stepId = `write-${iter}-${safePath}`;

            // step 内：只执行副作用并返回纯数据，不碰黑板
            const result = await step?.run(stepId, async () => {
              const sandbox = await getSandbox(sandboxId);
              const written: Record<string, string> = {};
              for (const file of normalizedInputFiles) {
                await sandbox.files.write(file.path, file.content);
                written[file.path] = file.content;
              }
              return written;
            });

            // step 外：成功后才更新黑板（合并，不覆盖已有文件）
            if (result && typeof result === "object") {
              network.state.data.files = {
                ...(network.state.data.files ?? {}),
                ...normalizeSandboxFiles(result),
              };
            }

            return { ok: true, written: result ?? {} };
          },
        }),
        // 编辑文件
        createTool({
          name: "edit",
          description:
            "Edit an existing file in the sandbox by replacing an exact old string with new content. Fails if the old string is not found.",
          parameters: z.object({
            path: z
              .string()
              .describe("Path relative to /home/user for the file to edit"),
            old: z.string().describe("The exact text to find and replace"),
            new: z.string().describe("The replacement text"),
          }),
          handler: async (
            { path, old, new: next },
            { step, network }: Tool.Options<AgentState>,
          ) => {
            const normalizedPath = normalizeSandboxFilePath(path);
            if (!normalizedPath) {
              return { ok: false, error: `Invalid file path: ${path}` };
            }

            const iter = network?.state.results.length ?? 0;
            const safePath = normalizedPath
              .slice(-30)
              .replace(/[^a-zA-Z0-9_-]/g, "_");
            const stepId = `edit-${iter}-${safePath}`;

            // step 内：只执行副作用并返回纯数据，不碰黑板
            const result = await step?.run(stepId, async () => {
              try {
                const sandbox = await getSandbox(sandboxId);
                const content = await sandbox.files.read(normalizedPath);
                if (!content.includes(old)) {
                  return {
                    ok: false,
                    error: `Old string not found in ${normalizedPath}`,
                  };
                }
                const updated = content.replace(old, next);
                await sandbox.files.write(normalizedPath, updated);
                return { ok: true, path: normalizedPath, updated };
              } catch (e) {
                const msg = `Edit failed: ${e} \n path: ${normalizedPath}`;
                console.error(msg);
                return { ok: false, error: msg };
              }
            });

            // step 外：成功后才更新黑板（合并，不覆盖已有文件）
            if (result && result.ok && "updated" in result) {
              network.state.data.files = {
                ...(network.state.data.files ?? {}),
                [result.path]: result.updated,
              };
              return { ok: true, edited: result.path };
            }

            return result ?? { ok: false, error: "Edit failed" };
          },
        }),
      ],
      lifecycle: {
        onResponse: async ({ result, network }) => {
          const lastAssistantText = lastAssistantMessageContent(result);
          if (lastAssistantText && network) {
            network.state.data.lastAssistantText = lastAssistantText;
            if (lastAssistantText.includes("<task_summary>")) {
              network.state.data.summary = lastAssistantText;
            }
          }
          return result;
        },
      },
    });

    const network = createNetwork<AgentState>({
      name: "code-agent-network",
      agents: [codeAgent],
      maxIter: 20,
      defaultState: state,
      router: async ({ network }) => {
        const summary = network.state.data.summary;
        if (summary) {
          return; // Stop the network if a summary is found
        }
        return codeAgent; // Continue with the same agent if no summary found
      },
    });
    const result = await network.run(event.data.value, { state });
    const responseGenerator = createAgent<AgentState>({
      name: "response-generator",
      description: "A response generator",
      system: withResponseLanguage(RESPONSE_PROMPT, responseLanguage),
      model: deepseek({ model: "deepseek-v4-flash" }),
    });
    const fragmentTitleGenerator = createAgent({
      name: "fragment-title-generator",
      description: "A fragment title generator",
      system: withResponseLanguage(
        FRAGMENT_TITLE_PROMPT,
        responseLanguage,
      ),
      model: deepseek({ model: "deepseek-v4-flash" }),
    });
    const { output: fragmentTitleOuput } = await fragmentTitleGenerator.run(
      result.state.data.summary,
    );
    const { output: responseOuput } = await responseGenerator.run(
      result.state.data.summary,
    );

    const normalizedFiles = normalizeSandboxFiles(
      result.state.data.files ?? {},
    );
    const fileCount = Object.keys(normalizedFiles).length;
    const { isError, summary } = resolveAgentOutcome({
      summary: result.state.data.summary,
      lastAssistantText: result.state.data.lastAssistantText,
      fileCount,
    });
    const sandboxUrl = await step.run("get-sandbox-url", async () => {
      const sandbox = await getSandbox(sandboxId);
      const host = sandbox.getHost(3000);
      return `http://${host}`;
    });
    await step.run("save-result", async () => {
      if (isError) {
        return await prisma.message.create({
          data: {
            projectId: event.data.projectId,
            content:
              "No files were created. Please check the logs for more details.",
            role: "ASSISTANT",
            type: "RESULT",
          },
        });
      }
      return await prisma.message.create({
        data: {
          projectId: event.data.projectId,
          content: parseAgentOutput(responseOuput),
          role: "ASSISTANT",
          type: "RESULT",
          fragment: {
            create: {
              sandboxUrl: sandboxUrl,
              title: parseAgentOutput(fragmentTitleOuput),
              files: normalizedFiles,
            },
          },
        },
      });
    });
    return {
      url: sandboxUrl,
      title: parseAgentOutput(fragmentTitleOuput),
      files: normalizedFiles,
      summary,
    };
  },
);
