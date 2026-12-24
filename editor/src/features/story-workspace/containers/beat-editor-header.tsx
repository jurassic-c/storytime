import { countDialogLines, parseDialogBeatBody } from "@storytime/schema";

import { beatKindMetaLine } from "../beat-kind-label.js";
import type { StoryGraphDocument } from "../story-document-types.js";
import { beatDisplayName } from "../entity-display-name.js";

type BeatEditorHeaderProps = {
  beat: StoryGraphDocument["beats"][number];
};

export function BeatEditorHeader({ beat }: BeatEditorHeaderProps) {
  const title = beatDisplayName(beat);
  const dialogBody = beat.kind === "dialog" ? parseDialogBeatBody(beat) : null;
  const dialogLineCount = dialogBody ? countDialogLines(dialogBody) : 0;

  const meta = beatKindMetaLine(beat, dialogLineCount);

  return (
    <header className="mb-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="text-xs text-muted-foreground">{meta}</p>
    </header>
  );
}