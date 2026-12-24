import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import { beatById } from "@/features/story-workspace/story-graph-mutations";

export function canMarkPathAsElse(
  document: StoryGraphDocument,
  pathId: string,
): { allowed: boolean; reason?: string } {
  const path = document.edges.beat.find((item) => item.id === pathId);
  if (!path) {
    return { allowed: false };
  }
  const fromBeat = beatById(document, path.fromBeatId);
  if (path.kind === "choice" || fromBeat?.kind === "choice") {
    return {
      allowed: false,
      reason:
        "Choice options are picked by the player — Else isn't used here. Gate each option instead.",
    };
  }
  if (fromBeat?.kind === "liveSet") {
    return {
      allowed: false,
      reason: "Else isn't used on Live Set exit paths.",
    };
  }
  return { allowed: true };
}

export function siblingElsePathId(
  document: StoryGraphDocument,
  pathId: string,
): string | undefined {
  const path = document.edges.beat.find((item) => item.id === pathId);
  if (!path) {
    return undefined;
  }
  return document.edges.beat.find(
    (edge) =>
      edge.id !== pathId && edge.fromBeatId === path.fromBeatId && edge.isElse === true,
  )?.id;
}