import { readFileSync } from "node:fs";

export function parseDockerignorePatterns(fileText: string): string[] {
  return fileText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"));
}

/** Root patterns that must appear in `editor/Dockerfile.dockerignore` (BuildKit replaces root file). */
export function expectedCompanionCorePatterns(rootPatterns: string[]): string[] {
  return rootPatterns.filter((pattern) => pattern !== "editor");
}

/** Companion patterns excluding editor-only noise (`editor/...`). */
export function companionCorePatterns(companionPatterns: string[]): string[] {
  return companionPatterns.filter((pattern) => !pattern.startsWith("editor/"));
}

export function assertEditorDockerignoreDrift(rootText: string, companionText: string): void {
  const rootPatterns = parseDockerignorePatterns(rootText);
  const companionPatterns = parseDockerignorePatterns(companionText);

  const expectedCore = expectedCompanionCorePatterns(rootPatterns);
  const actualCore = companionCorePatterns(companionPatterns);

  const missingInCompanion = expectedCore.filter((p) => !actualCore.includes(p));
  const extraInCompanion = actualCore.filter((p) => !expectedCore.includes(p));

  const errors: string[] = [];
  if (missingInCompanion.length > 0) {
    errors.push(
      `editor/Dockerfile.dockerignore is missing root patterns: ${missingInCompanion.join(", ")}`,
    );
  }
  if (extraInCompanion.length > 0) {
    errors.push(
      `editor/Dockerfile.dockerignore has unexpected non-editor patterns: ${extraInCompanion.join(", ")}`,
    );
  }

  if (rootPatterns.includes("editor")) {
    const companionHasEditorLine = companionPatterns.includes("editor");
    if (companionHasEditorLine) {
      errors.push(
        "editor/Dockerfile.dockerignore must not list `editor` (root excludes editor; companion omits that line).",
      );
    }
  }

  if (errors.length > 0) {
    throw new Error(
      `${errors.join(" ")}\nUpdate both .dockerignore and editor/Dockerfile.dockerignore so they stay in sync.`,
    );
  }
}

export function readAndAssertEditorDockerignoreDrift(
  rootPath: string,
  companionPath: string,
): void {
  const rootText = readFileSync(rootPath, "utf8");
  const companionText = readFileSync(companionPath, "utf8");
  assertEditorDockerignoreDrift(rootText, companionText);
}