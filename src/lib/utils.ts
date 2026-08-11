import { AgentResult, TextMessage } from "@inngest/agent-kit";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

import { type TreeItem } from "@/types";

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

/**
 * Convert a record of files to a tree structure.
 * @param files - Record of file paths to content
 * @returns Tree structure for TreeView component
 */
export function convertFilesToTreeItems(
  files: Record<string, string>,
): TreeItem[] {
  const root: TreeItem[] = [];

  for (const filePath of Object.keys(files)) {
    const parts = filePath.split("/").filter(Boolean);
    let currentLevel = root;
    let currentPath = "";

    parts.forEach((part, index) => {
      currentPath = currentPath ? `${currentPath}/${part}` : part;
      const isFile = index === parts.length - 1;

      let existing = currentLevel.find((item) => item.name === part);
      if (!existing) {
        existing = {
          name: part,
          path: currentPath,
          type: isFile ? "file" : "folder",
          ...(isFile ? {} : { children: [] }),
        };
        currentLevel.push(existing);
      }
      if (!isFile && existing.children) {
        currentLevel = existing.children;
      }
    });
  }

  return root;
}

