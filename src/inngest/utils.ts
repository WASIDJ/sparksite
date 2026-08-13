import type { Message } from "@inngest/agent-kit";
import Sandbox from "e2b";

export async function getSandbox(sandboxId: string) {
  const sandbox = await Sandbox.connect(sandboxId);
  return sandbox;
}
export const parseAgentOutput = (value: Message[]) => {
  for (let index = value.length - 1; index >= 0; index -= 1) {
    const output = value[index];

    if (output.role !== "assistant" || output.type !== "text") {
      continue;
    }

    const content =
      typeof output.content === "string"
        ? output.content
        : output.content.map((part) => part.text).join("");
    const trimmedContent = content.trim();

    if (trimmedContent) {
      return trimmedContent;
    }
  }

  throw new Error("Agent output did not contain assistant text");
};
