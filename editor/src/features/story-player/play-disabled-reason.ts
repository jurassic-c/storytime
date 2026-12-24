import type { HypermediaAction } from "@/lib/api-client";
import type { WorkspaceSavePhase } from "@/state/story-workspace-store";

export const PLAY_DISABLED_COPY = {
  dirty: "Save your story before you can play.",
  validationErrors: "Fix validation errors, then save, to play.",
  unavailable: "Play isn't available for this story.",
} as const;

export type PlayGatingInput = {
  dirty: boolean;
  savePhase: WorkspaceSavePhase;
  playAction: HypermediaAction | null;
  validationErrorCount: number;
};

export function isWorkspacePlayEnabled(input: PlayGatingInput): boolean {
  if (input.dirty || input.savePhase === "saving") {
    return false;
  }
  return input.playAction != null;
}

export function resolvePlayDisabledReason(
  input: PlayGatingInput,
): string | null {
  if (isWorkspacePlayEnabled(input)) {
    return null;
  }
  if (input.dirty || input.savePhase === "saving") {
    return PLAY_DISABLED_COPY.dirty;
  }
  if (input.playAction == null && input.validationErrorCount > 0) {
    return PLAY_DISABLED_COPY.validationErrors;
  }
  if (input.playAction == null) {
    return PLAY_DISABLED_COPY.unavailable;
  }
  return null;
}