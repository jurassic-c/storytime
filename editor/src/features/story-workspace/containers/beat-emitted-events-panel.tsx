import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";

import { ContainerGroup } from "./container-group.js";

export const BEAT_LIFECYCLE_EMITTED_EVENT_LABELS = ["Beat enters", "Beat ends"] as const;

export const MOVE_CHARACTER_EMITTED_EVENT_LABELS = [
  ...BEAT_LIFECYCLE_EMITTED_EVENT_LABELS,
  "Character entered set",
  "Character enters location",
  "Character left set",
] as const;

export const TIMER_BEAT_EMITTED_EVENT_LABELS = [
  ...BEAT_LIFECYCLE_EMITTED_EVENT_LABELS,
  "Timer finished",
] as const;

export const CHANGE_ACTIVE_SET_EMITTED_EVENT_LABELS = BEAT_LIFECYCLE_EMITTED_EVENT_LABELS;

/** @deprecated use BEAT_LIFECYCLE_EMITTED_EVENT_LABELS */
export const NARRATION_EMITTED_EVENT_LABELS = BEAT_LIFECYCLE_EMITTED_EVENT_LABELS;

type BeatEmittedEventsPanelProps = {
  document: StoryGraphDocument;
  beatId: string;
};

export function BeatEmittedEventsPanel({ document, beatId }: BeatEmittedEventsPanelProps) {
  const beat = document.beats.find((item) => item.id === beatId);
  if (!beat) {
    return null;
  }

  const labels =
    beat.kind === "moveCharacter"
      ? MOVE_CHARACTER_EMITTED_EVENT_LABELS
      : beat.kind === "timer"
        ? TIMER_BEAT_EMITTED_EVENT_LABELS
        : beat.kind === "changeActiveSet"
          ? CHANGE_ACTIVE_SET_EMITTED_EVENT_LABELS
          : beat.kind === "narration" ||
              beat.kind === "choice" ||
              beat.kind === "dialog"
            ? BEAT_LIFECYCLE_EMITTED_EVENT_LABELS
            : null;

  if (!labels) {
    return null;
  }

  return (
    <ContainerGroup title="Emitted by this beat">
      <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
        {labels.map((label) => (
          <li key={label}>{label}</li>
        ))}
      </ul>
    </ContainerGroup>
  );
}