import { Label } from "@/components/ui/label";
import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import {
  readTimerBeatDurationSeconds,
  setTimerBeatDurationSeconds,
} from "@/features/story-workspace/story-graph-mutations";

type TimerBeatFieldsProps = {
  document: StoryGraphDocument;
  beatId: string;
  onDocumentChange: (next: StoryGraphDocument) => void;
};

export function TimerBeatFields({
  document,
  beatId,
  onDocumentChange,
}: TimerBeatFieldsProps) {
  const seconds = readTimerBeatDurationSeconds(document, beatId);
  const inputValue = seconds === null ? "" : String(seconds);

  return (
    <div className="space-y-1 max-w-sm">
      <Label htmlFor="timer-beat-duration-seconds">Duration (seconds)</Label>
      <input
        id="timer-beat-duration-seconds"
        type="number"
        min={0}
        step={1}
        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        value={inputValue}
        onChange={(event) => {
          const raw = event.target.value;
          if (raw.trim() === "") {
            onDocumentChange(setTimerBeatDurationSeconds(document, beatId, Number.NaN));
            return;
          }
          onDocumentChange(
            setTimerBeatDurationSeconds(document, beatId, Number(event.target.value)),
          );
        }}
      />
      <p className="text-xs text-muted-foreground">
        Timer starts when play enters this beat. Zero seconds finishes immediately. Use this
        beat&apos;s id in Live Set timer filters.
      </p>
    </div>
  );
}