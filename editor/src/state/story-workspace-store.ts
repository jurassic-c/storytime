export const SAVE_FAILURE_COPY =
  "We couldn’t save your story. Your edits are still on this page — try again.";

export type WorkspaceSavePhase = "idle" | "saving" | "error";

export type WorkspaceSnapshot = {
  title: string;
  documentJson: string;
};

export function toWorkspaceSnapshot(title: string, document: unknown): WorkspaceSnapshot {
  return {
    title,
    documentJson: JSON.stringify(document),
  };
}

export function isWorkspaceDirty(
  saved: WorkspaceSnapshot,
  draft: WorkspaceSnapshot,
): boolean {
  return saved.title !== draft.title || saved.documentJson !== draft.documentJson;
}

export function workspaceStatusLabel(input: {
  dirty: boolean;
  savePhase: WorkspaceSavePhase;
}): string {
  if (input.savePhase === "saving") {
    return "Saving…";
  }
  if (input.dirty) {
    return "Unsaved changes";
  }
  return "All changes saved";
}

export function workspaceStatusLabelCompact(input: {
  dirty: boolean;
  savePhase: WorkspaceSavePhase;
}): string {
  const label = workspaceStatusLabel(input);
  if (label === "Unsaved changes") {
    return "Unsaved";
  }
  if (label === "All changes saved") {
    return "Saved";
  }
  return label;
}

export function canInvokeWorkspaceSave(input: {
  dirty: boolean;
  savePhase: WorkspaceSavePhase;
  hasUpdateAction: boolean;
  playOpen?: boolean;
}): boolean {
  if (input.playOpen) {
    return false;
  }
  return input.hasUpdateAction && input.dirty && input.savePhase !== "saving";
}