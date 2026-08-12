import type { AgentResult } from "@inngest/agent-kit";

type AgentOutput = Pick<AgentResult, "output">;

export function lastAssistantMessageContent(
  result: AgentOutput,
): string | undefined {
  for (let index = result.output.length - 1; index >= 0; index -= 1) {
    const message = result.output[index];

    if (message.role !== "assistant" || message.type !== "text") {
      continue;
    }

    const content =
      typeof message.content === "string"
        ? message.content
        : message.content.map((part) => part.text).join("");
    const trimmedContent = content.trim();

    if (trimmedContent) {
      return trimmedContent;
    }
  }

  return undefined;
}

export function resolveAgentSummary({
  summary,
  lastAssistantText,
  fileCount,
}: {
  summary?: string;
  lastAssistantText?: string;
  fileCount: number;
}): string {
  const resolvedSummary = [summary, lastAssistantText]
    .map((value) => value?.trim())
    .find((value): value is string => Boolean(value));

  if (resolvedSummary) {
    return resolvedSummary;
  }

  return `Generated project with ${fileCount} ${fileCount === 1 ? "file" : "files"}.`;
}

export function resolveAgentOutcome({
  summary,
  lastAssistantText,
  fileCount,
}: {
  summary?: string;
  lastAssistantText?: string;
  fileCount: number;
}): { isError: boolean; summary: string } {
  return {
    isError: fileCount === 0,
    summary: resolveAgentSummary({ summary, lastAssistantText, fileCount }),
  };
}
