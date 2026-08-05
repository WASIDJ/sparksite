import { createAgent } from "@inngest/agent-kit";
import { inngest } from "./client";
import { deepseek } from "@inngest/ai";
import Sandbox from "e2b";
import { getSandbox } from "./utils";

export const helloWorld = inngest.createFunction(
  { id: "hello-world", triggers: { event: "test/hello.world" } },
  async ({ event, step }) => {
    const sandboxId = await step.run("get-sandbox-id", async () => {
      const sandbox = await Sandbox.create("sparksite-nextjs-test-2");
      return sandbox.sandboxId;
    });
    const codeAgent = createAgent({
      name: "code-agent",
      system:
        "你是一个精通Next.JS的开发者.你写可读,可维护的代码.你写简单的Next.JS代码和React snippets.",
      model: deepseek({ model: "deepseek-v4-flash" }),
    });
    const { output } = await codeAgent.run(
      `Write the following snippet,${event.data.value}`,
    );
    const sandboxUrl = await step.run("get-sandbox-url", async () => {
      const sandbox = await getSandbox(sandboxId);
      const host = sandbox.getHost(3000);
      return `http://${host}`;
    });
    return {
      output,
      sandboxUrl,
    };
  },
);
