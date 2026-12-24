import type { StoryGraphDocument } from "./story-document-types.js";

type BeatKindSource = Pick<StoryGraphDocument["beats"][number], "kind" | "id">;

export function beatKindLabel(beat: BeatKindSource): string {
  switch (beat.kind) {
    case "choice":
      return "Choice beat";
    case "changeActiveSet":
      return "Change active set beat";
    case "moveCharacter":
      return "Move character(s) beat";
    case "timer":
      return "Timer beat";
    case "liveSet":
      return "Live Set";
    case "dialog":
      return "Dialog beat";
    default:
      return "Narration beat";
  }
}

export function dialogLineCountLabel(count: number): string {
  return `${count} ${count === 1 ? "line" : "lines"}`;
}

export function beatKindMetaLine(beat: BeatKindSource, dialogLineCount: number): string {
  const kindLabel = beatKindLabel(beat);
  if (beat.kind === "dialog" && dialogLineCount > 0) {
    return `${kindLabel} · ${dialogLineCountLabel(dialogLineCount)} · ${beat.id}`;
  }
  return `${kindLabel} · ${beat.id}`;
}