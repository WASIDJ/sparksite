import { describe, expect, test } from "bun:test";

import { resolveLanguage, withResponseLanguage } from "./languages";

describe("resolveLanguage", () => {
  test("keeps supported languages and defaults legacy events to Chinese", () => {
    expect(resolveLanguage("en")).toBe("en");
    expect(resolveLanguage("zh")).toBe("zh");
    expect(resolveLanguage(undefined)).toBe("zh");
    expect(resolveLanguage("de")).toBe("zh");
  });
});

describe("withResponseLanguage", () => {
  test("injects an authoritative Simplified Chinese response instruction", () => {
    const prompt = withResponseLanguage("Generate a final response.", "zh");

    expect(prompt).toContain("Simplified Chinese (简体中文)");
    expect(prompt).toContain("Treat this setting as authoritative");
  });

  test("injects an English response instruction", () => {
    expect(withResponseLanguage("Generate a title.", "en")).toContain(
      "Response language (mandatory): English",
    );
  });
});
