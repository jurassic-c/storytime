/** @vitest-environment node */
import { describe, expect, it } from "vitest";

import {
  canInvokeWorkspaceSave,
  isWorkspaceDirty,
  toWorkspaceSnapshot,
  workspaceStatusLabel,
} from "./story-workspace-store.js";

describe("story-workspace-store", () => {
  it("detects dirty state when the title changes", () => {
    const saved = toWorkspaceSnapshot("Untitled story", { id: "s1" });
    const draft = toWorkspaceSnapshot("Moonlit Crossing", { id: "s1" });
    expect(isWorkspaceDirty(saved, draft)).toBe(true);
  });

  it("reports saving and saved status labels", () => {
    expect(
      workspaceStatusLabel({ dirty: true, savePhase: "saving" }),
    ).toBe("Saving…");
    expect(
      workspaceStatusLabel({ dirty: false, savePhase: "idle" }),
    ).toBe("All changes saved");
    expect(
      workspaceStatusLabel({ dirty: true, savePhase: "idle" }),
    ).toBe("Unsaved changes");
  });

  it("allows save only when dirty and updateStory is present", () => {
    expect(
      canInvokeWorkspaceSave({
        dirty: true,
        savePhase: "idle",
        hasUpdateAction: true,
      }),
    ).toBe(true);
    expect(
      canInvokeWorkspaceSave({
        dirty: true,
        savePhase: "idle",
        hasUpdateAction: false,
      }),
    ).toBe(false);
  });

  it("blocks save while play modal is open", () => {
    expect(
      canInvokeWorkspaceSave({
        dirty: true,
        savePhase: "idle",
        hasUpdateAction: true,
        playOpen: true,
      }),
    ).toBe(false);
  });
});