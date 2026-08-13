import { describe, expect, test } from "bun:test";
import type { Message } from "@inngest/agent-kit";

import { parseAgentOutput } from "./utils";

describe("parseAgentOutput", () => {
  test("skips DeepSeek reasoning and returns the assistant response", () => {
    const output = [
      {
        type: "reasoning",
        role: "assistant",
        content: "The user wants a short message describing the app.",
      },
      {
        type: "text",
        role: "assistant",
        content: "我帮你做了一个功能完整的网页计算器应用！",
        stop_reason: "stop",
      },
    ] as Message[];

    expect(parseAgentOutput(output)).toBe(
      "我帮你做了一个功能完整的网页计算器应用！",
    );
  });

  test("joins structured text content and trims whitespace", () => {
    const output = [
      {
        type: "text",
        role: "assistant",
        content: [
          { type: "text", text: "  Calculator " },
          { type: "text", text: "App  " },
        ],
        stop_reason: "stop",
      },
    ] as Message[];

    expect(parseAgentOutput(output)).toBe("Calculator App");
  });

  test("throws instead of persisting a placeholder without assistant text", () => {
    const output = [
      {
        type: "reasoning",
        role: "assistant",
        content: "Thinking only",
      },
    ] as Message[];

    expect(() => parseAgentOutput(output)).toThrow(
      "Agent output did not contain assistant text",
    );
  });
});
