import type { RefObject } from "react";
import { countDialogLines, parseDialogBeatBody } from "@storytime/schema";

import { beatKindMetaLine } from "../beat-kind-label.js";
import { BeatDeleteControl } from "../beat-delete-control.js";
import { beatDisplayName } from "../entity-display-name.js";
import type { StoryGraphDocument } from "../story-document-types.js";
import { ContainerGroup } from "./container-group.js";

const SUMMARY_HINT =
  "Details are edited in the beat editor. Use Open beat or double-click this beat.";

export const SCENE_BEAT_EMPTY_COPY =
  "Select a beat on the canvas or in the outline.";

const BEAT_GRAPH_HELPER =
  "Select a beat to highlight it. Open beat to edit narration, choices, timers, and reactions.";

type SceneBeatSummaryProps = {
  document: StoryGraphDocument;
  beatId: string;
  onDocumentChange: (next: StoryGraphDocument) => void;
  onBeatDeleted?: (successorBeatId: string) => void;
  onFocusHighlightedBeat?: () => void;
  highlightedBeatHeadingRef?: RefObject<HTMLHeadingElement | null>;
};

export function SceneBeatSummary({
  document,
  beatId,
  onDocumentChange,
  onBeatDeleted,
  onFocusHighlightedBeat,
  highlightedBeatHeadingRef,
}: SceneBeatSummaryProps) {
  const beat = document.beats.find((item) => item.id === beatId);
  if (!beat) {
    return (
      <ContainerGroup title="Highlighted beat">
        <p className="text-sm text-muted-foreground">{SCENE_BEAT_EMPTY_COPY}</p>
      </ContainerGroup>
    );
  }

  const title = beatDisplayName(beat);
  const dialogBody = beat.kind === "dialog" ? parseDialogBeatBody(beat) : null;
  const dialogLineCount = dialogBody ? countDialogLines(dialogBody) : 0;

  const meta = beatKindMetaLine(beat, dialogLineCount);

  return (
    <ContainerGroup title="Highlighted beat">
      <div className="space-y-2" data-testid="scene-beat-summary-content">
        <h3
          ref={highlightedBeatHeadingRef}
          tabIndex={-1}
          data-testid="highlighted-beat-heading"
          className="text-base font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          {title}
        </h3>
        <p className="text-xs text-muted-foreground">{meta}</p>
        <p className="text-sm text-muted-foreground">{SUMMARY_HINT}</p>
        <BeatDeleteControl
          document={document}
          beatId={beatId}
          onDocumentChange={onDocumentChange}
          onDeleted={onBeatDeleted}
          onFocusHighlightedBeat={onFocusHighlightedBeat}
        />
      </div>
    </ContainerGroup>
  );
}

export function SceneBeatSummaryEmptyState() {
  return (
    <ContainerGroup title="Highlighted beat">
      <p className="text-sm text-muted-foreground">{SCENE_BEAT_EMPTY_COPY}</p>
    </ContainerGroup>
  );
}

export function SceneBeatGraphHelper() {
  return (
    <ContainerGroup title="Beat graph">
      <p className="text-sm text-muted-foreground">{BEAT_GRAPH_HELPER}</p>
    </ContainerGroup>
  );
}
