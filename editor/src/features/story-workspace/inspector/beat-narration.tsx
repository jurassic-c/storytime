import { Label } from "@/components/ui/label";

import type { StoryGraphDocument } from "../story-document-types.js";

function narrationTextFromBeat(beat: StoryGraphDocument["beats"][number]): string {
  if (beat.body && typeof beat.body === "object" && beat.body !== null) {
    const text = (beat.body as { text?: unknown }).text;
    return typeof text === "string" ? text : "";
  }
  return "";
}

type BeatNarrationInspectorProps = {
  document: StoryGraphDocument;
  beatId: string;
  onNarrationTextChange: (beatId: string, text: string) => void;
};

export function BeatNarrationInspector({
  document,
  beatId,
  onNarrationTextChange,
}: BeatNarrationInspectorProps) {
  const beat = document.beats.find((item) => item.id === beatId);
  if (!beat || beat.kind !== "narration") {
    return null;
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="narration-text">Narration text</Label>
        <textarea
          id="narration-text"
          className="min-h-[7rem] w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          value={narrationTextFromBeat(beat)}
          onChange={(event) => onNarrationTextChange(beatId, event.target.value)}
        />
      </div>
    </div>
  );
}