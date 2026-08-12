import { describe, expect, test } from "bun:test";
import type { AgentResult } from "@inngest/agent-kit";

import {
  lastAssistantMessageContent,
  resolveAgentOutcome,
  resolveAgentSummary,
} from "./agent-summary";

type AgentOutput = Pick<AgentResult, "output">;

describe("lastAssistantMessageContent", () => {
  test("returns the most recent non-empty assistant text", () => {
    const result = {
      output: [
        {
          type: "text",
          role: "assistant",
          content: "Implemented the requested page.",
        },
        {
          type: "tool_call",
          role: "assistant",
          tools: [],
          stop_reason: "tool",
        },
      ],
    } as AgentOutput;

    expect(lastAssistantMessageContent(result)).toBe(
      "Implemented the requested page.",
    );
  });

  test("joins structured text content and trims whitespace", () => {
    const result = {
      output: [
        {
          type: "text",
          role: "assistant",
          content: [
            { type: "text", text: "  Generated " },
            { type: "text", text: "the dashboard.  " },
          ],
        },
      ],
    } as AgentOutput;

    expect(lastAssistantMessageContent(result)).toBe(
      "Generated the dashboard.",
    );
  });
});

describe("resolveAgentSummary", () => {
  test("prefers the tagged summary captured by the lifecycle", () => {
    expect(
      resolveAgentSummary({
        summary: "<task_summary>Built a dashboard.</task_summary>",
        lastAssistantText: "A less specific response",
        fileCount: 3,
      }),
    ).toBe("<task_summary>Built a dashboard.</task_summary>");
  });

  test("falls back to the last valid assistant text", () => {
    expect(
      resolveAgentSummary({
        lastAssistantText: "Finished generating the dashboard.",
        fileCount: 3,
      }),
    ).toBe("Finished generating the dashboard.");
  });

  test("generates a stable summary when the model produced no text", () => {
    expect(resolveAgentSummary({ fileCount: 4 })).toBe(
      "Generated project with 4 files.",
    );
    expect(
      resolveAgentSummary({
        summary: "  ",
        lastAssistantText: "",
        fileCount: 1,
      }),
    ).toBe("Generated project with 1 file.");
  });
});

describe("resolveAgentOutcome", () => {
  test("treats generated files without a summary as a success", () => {
    expect(resolveAgentOutcome({ fileCount: 2 })).toEqual({
      isError: false,
      summary: "Generated project with 2 files.",
    });
  });

  test("still treats an empty file result as an error", () => {
    expect(
      resolveAgentOutcome({
        summary: "<task_summary>No files changed.</task_summary>",
        fileCount: 0,
      }),
    ).toEqual({
      isError: true,
      summary: "<task_summary>No files changed.</task_summary>",
    });
  });
});
