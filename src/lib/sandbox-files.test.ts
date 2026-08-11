import { describe, expect, test } from "bun:test";

import {
  normalizeSandboxFilePath,
  normalizeSandboxFiles,
} from "./sandbox-files";

describe("normalizeSandboxFilePath", () => {
  test("keeps paths relative to the sandbox workdir", () => {
    expect(normalizeSandboxFilePath("src/app/page.tsx")).toBe(
      "src/app/page.tsx",
    );
  });

  test("removes the sandbox workdir from absolute paths", () => {
    expect(normalizeSandboxFilePath("/home/user/src/app/page.tsx")).toBe(
      "src/app/page.tsx",
    );
  });

  test("normalizes separators and dot segments", () => {
    expect(
      normalizeSandboxFilePath("./src//app/components/../page.tsx"),
    ).toBe("src/app/page.tsx");
  });
});

describe("normalizeSandboxFiles", () => {
  test("merges relative and absolute aliases into one file", () => {
    expect(
      normalizeSandboxFiles({
        "src/app/page.tsx": "old content",
        "/home/user/src/app/page.tsx": "latest content",
      }),
    ).toEqual({
      "src/app/page.tsx": "latest content",
    });
  });
});
