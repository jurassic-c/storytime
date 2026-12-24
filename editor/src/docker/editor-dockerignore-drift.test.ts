/** @vitest-environment node */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  assertEditorDockerignoreDrift,
  companionCorePatterns,
  expectedCompanionCorePatterns,
  parseDockerignorePatterns,
  readAndAssertEditorDockerignoreDrift,
} from "./editor-dockerignore-drift";

function resolveDockerignorePaths(): { root: string; companion: string } {
  const composeRoot = "/dockerignore-drift/root.dockerignore";
  const composeCompanion = "/dockerignore-drift/editor.Dockerfile.dockerignore";
  if (existsSync(composeRoot) && existsSync(composeCompanion)) {
    return { root: composeRoot, companion: composeCompanion };
  }
  const repoRoot = resolve(import.meta.dirname, "../../..");
  return {
    root: resolve(repoRoot, ".dockerignore"),
    companion: resolve(repoRoot, "editor/Dockerfile.dockerignore"),
  };
}

// Packaging contract: keep editor ignore rules aligned with the repo root.
describe("editor Dockerignore drift", () => {
  it("parses patterns without comments", () => {
    const patterns = parseDockerignorePatterns("# header\nnode_modules\n\n# tail\ndist");
    expect(patterns).toEqual(["node_modules", "dist"]);
  });

  it("expects companion core = root minus editor line", () => {
    expect(expectedCompanionCorePatterns(["editor", "node_modules", "tools"])).toEqual([
      "node_modules",
      "tools",
    ]);
    expect(companionCorePatterns(["node_modules", "editor/node_modules", "tools"])).toEqual([
      "node_modules",
      "tools",
    ]);
  });

  it("flags missing root patterns in companion", () => {
    expect(() =>
      assertEditorDockerignoreDrift(
        "node_modules\n.env\n",
        "node_modules\n",
      ),
    ).toThrow(/missing root patterns: \.env/);
  });

  it("keeps root .dockerignore and editor/Dockerfile.dockerignore in sync", () => {
    const { root, companion } = resolveDockerignorePaths();
    expect(existsSync(root), `missing ${root}`).toBe(true);
    expect(existsSync(companion), `missing ${companion}`).toBe(true);
    readAndAssertEditorDockerignoreDrift(root, companion);
  });
});