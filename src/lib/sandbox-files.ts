const SANDBOX_WORKDIR = "/home/user";

export function normalizeSandboxFilePath(filePath: string): string {
  let normalizedPath = filePath.trim().replaceAll("\\", "/");
  normalizedPath = normalizedPath.replace(/\/{2,}/g, "/");

  if (normalizedPath === SANDBOX_WORKDIR) {
    return "";
  }

  if (normalizedPath.startsWith(`${SANDBOX_WORKDIR}/`)) {
    normalizedPath = normalizedPath.slice(SANDBOX_WORKDIR.length + 1);
  }

  const segments: string[] = [];

  for (const segment of normalizedPath.split("/")) {
    if (!segment || segment === ".") {
      continue;
    }

    if (segment === "..") {
      segments.pop();
      continue;
    }

    segments.push(segment);
  }

  return segments.join("/");
}

export function normalizeSandboxFiles(
  files: Record<string, string>,
): Record<string, string> {
  const normalizedFiles: Record<string, string> = {};

  for (const [filePath, content] of Object.entries(files)) {
    const normalizedPath = normalizeSandboxFilePath(filePath);

    if (normalizedPath) {
      normalizedFiles[normalizedPath] = content;
    }
  }

  return normalizedFiles;
}
