import { useState } from "react";

import { beatDisplayName } from "@/features/story-workspace/entity-display-name";
import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import {
  addBeatListenerFromHearableEvent,
  addLiveSetListenerFromHearableEvent,
  addSceneRuleListenerFromHearableEvent,
} from "@/features/story-workspace/story-graph-mutations";

import { SCENE_HEARABLE_EVENTS } from "./scene-hearable-events.js";

type LiveSetHearableCatalogPanelProps = {
  document: StoryGraphDocument;
  onDocumentChange: (next: StoryGraphDocument) => void;
  onListenerAdded?: (listenerId: string) => void;
} & (
  | { host: "liveSet"; liveSetBeatId: string }
  | { host: "sceneRules"; sceneId: string }
  | { host: "beatListeners"; beatId: string }
);

const BEAT_PICKER_EVENTS = new Set(["beat.entered", "beat.ended"]);

export function LiveSetHearableCatalogPanel({
  document,
  onDocumentChange,
  onListenerAdded,
  ...hostProps
}: LiveSetHearableCatalogPanelProps) {
  const [expandedBeatEvent, setExpandedBeatEvent] = useState<string | null>(null);

  const sceneId =
    hostProps.host === "liveSet"
      ? document.beats.find((beat) => beat.id === hostProps.liveSetBeatId)?.sceneId
      : hostProps.host === "beatListeners"
        ? document.beats.find((beat) => beat.id === hostProps.beatId)?.sceneId
        : hostProps.sceneId;

  const beatPickerOptions =
    hostProps.host === "liveSet"
      ? [
          {
            beatId: hostProps.liveSetBeatId,
            label: `This Live Set — ${beatDisplayName(
              document.beats.find((beat) => beat.id === hostProps.liveSetBeatId) ?? {
                id: hostProps.liveSetBeatId,
              },
            )}`,
            kind: "liveSet",
          },
          ...document.beats
            .filter(
              (beat) => beat.sceneId === sceneId && beat.id !== hostProps.liveSetBeatId,
            )
            .map((beat) => ({
              beatId: beat.id,
              label: beatDisplayName(beat),
              kind: beat.kind ?? "beat",
            })),
        ]
      : document.beats
          .filter((beat) => beat.sceneId === sceneId)
          .map((beat) => ({
            beatId: beat.id,
            label: beatDisplayName(beat),
            kind: beat.kind ?? "beat",
          }));

  const beatPickerHint =
    hostProps.host === "liveSet"
      ? "Which beat? (This Live Set is an option)"
      : "Which beat in this scene?";

  const addFromCatalog = (eventCode: string, filterBeatId?: string) => {
    if (hostProps.host === "liveSet") {
      const { document: next, listenerId } = addLiveSetListenerFromHearableEvent(
        document,
        hostProps.liveSetBeatId,
        eventCode,
        { filterBeatId },
      );
      onDocumentChange(next);
      onListenerAdded?.(listenerId);
    } else if (hostProps.host === "beatListeners") {
      const { document: next, listenerId } = addBeatListenerFromHearableEvent(
        document,
        hostProps.beatId,
        eventCode,
        { filterBeatId },
      );
      onDocumentChange(next);
      onListenerAdded?.(listenerId);
    } else {
      const { document: next, listenerId } = addSceneRuleListenerFromHearableEvent(
        document,
        hostProps.sceneId,
        eventCode,
        { filterBeatId },
      );
      onDocumentChange(next);
      onListenerAdded?.(listenerId);
    }
    setExpandedBeatEvent(null);
  };

  const scene =
    hostProps.host === "sceneRules"
      ? document.scenes.find((item) => item.id === hostProps.sceneId)
      : undefined;

  return (
    <div>
      <p className="mb-2 text-xs text-muted-foreground">Scene starts is not in this list.</p>
      <ul className="space-y-2">
        {SCENE_HEARABLE_EVENTS.map((entry) => {
          const isBeatPicker = BEAT_PICKER_EVENTS.has(entry.code);
          const expanded = isBeatPicker && expandedBeatEvent === entry.code;

          if (isBeatPicker && expanded) {
            return (
              <li key={entry.code} className="space-y-2 rounded-md border border-border p-2">
                <button
                  type="button"
                  className="w-full rounded-md border border-border px-3 py-2 text-left text-sm"
                  aria-expanded="true"
                  aria-label={`Add listener for ${entry.label} on a scene beat`}
                  onClick={() => setExpandedBeatEvent(null)}
                >
                  <span className="font-medium">{entry.label}</span>
                  <code className="mt-1 block text-xs text-muted-foreground">{entry.code}</code>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    Pick a beat in this scene…
                  </span>
                </button>
                <p className="text-xs text-muted-foreground">{beatPickerHint}</p>
                <ul
                  className="max-h-none space-y-1"
                  role="listbox"
                  aria-label={`${entry.label} — pick a beat`}
                >
                  {beatPickerOptions.map((option) => (
                    <li key={option.beatId} role="presentation">
                      <button
                        type="button"
                        role="option"
                        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-left text-sm hover:bg-muted/40"
                        onClick={() => addFromCatalog(entry.code, option.beatId)}
                      >
                        <span>{option.label}</span>
                        <span className="text-xs capitalize text-muted-foreground">
                          {option.kind === "liveSet" ? "Live Set" : option.kind}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </li>
            );
          }

          return (
            <li key={entry.code}>
              <button
                type="button"
                className="min-h-11 w-full rounded-md border border-border px-3 py-2 text-left text-sm hover:bg-muted/40"
                aria-expanded={isBeatPicker ? false : undefined}
                aria-label={`Add listener for ${entry.label}`}
                onClick={() => {
                  if (isBeatPicker) {
                    setExpandedBeatEvent(entry.code);
                    return;
                  }
                  addFromCatalog(entry.code);
                }}
              >
                <span className="font-medium">{entry.label}</span>
                <code className="mt-1 block text-xs text-muted-foreground">{entry.code}</code>
                {isBeatPicker ? (
                  <span className="mt-1 block text-xs text-muted-foreground">
                    Pick a beat in this scene…
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
      {hostProps.host === "sceneRules" && !scene ? (
        <p className="mt-2 text-sm text-muted-foreground">Scene not found.</p>
      ) : null}
    </div>
  );
}