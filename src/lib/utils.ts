import { AgentResult, TextMessage } from "@inngest/agent-kit";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
export const lastAssisantMessageContent = (result: AgentResult) => {
  const lastAssisantMessageIndex = result.output.findLastIndex(
    (message) => message.role === "assistant",
  );
  const message =
    (result.output[lastAssisantMessageIndex] as TextMessage) || undefined;
  return message?.content
    ? typeof message.content === "string"
      ? message.content
      : message.content.map((c) => c.text).join("")
    : undefined;
};
