import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

import type { StoryGraphDocument } from "../story-document-types.js";
import { timerAttachmentsForBeat } from "../story-graph-mutations.js";

type BeatAttachmentsInspectorProps = {
  document: StoryGraphDocument;
  beatId: string;
  columnLayout?: boolean;
  onAddTimer: (beatId: string) => void;
  onTimerDurationChange: (beatId: string, attachmentId: string, seconds: number) => void;
  onRemoveTimer: (beatId: string, attachmentId: string) => void;
};

export function BeatAttachmentsInspector({
  document,
  beatId,
  columnLayout = false,
  onAddTimer,
  onTimerDurationChange,
  onRemoveTimer,
}: BeatAttachmentsInspectorProps) {
  const timers = timerAttachmentsForBeat(document, beatId);

  return (
    <div className="space-y-3">
      <div>
        {columnLayout ? null : (
          <p className="text-sm font-medium">Attachments</p>
        )}
        <p className="text-xs text-muted-foreground">
          Timers only emit events. Duration only — timers do not auto-start. Wire{" "}
          <strong>When Beat enters</strong> → <strong>Start timer</strong> (or{" "}
          <strong>When Scene starts</strong> for scene-wide timing).
        </p>
      </div>
      {timers.map((timer) => (
        <div key={timer.id} className="space-y-2 rounded-md border p-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium">Timer</span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 px-2 text-xs"
              onClick={() => onRemoveTimer(beatId, timer.id)}
            >
              Remove
            </Button>
          </div>
          <div className="space-y-1">
            <Label htmlFor={`timer-duration-${timer.id}`}>Duration (seconds)</Label>
            <input
              id={`timer-duration-${timer.id}`}
              type="number"
              min={0.5}
              step={0.5}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={timer.durationMs / 1000}
              onChange={(event) =>
                onTimerDurationChange(beatId, timer.id, Number(event.target.value))
              }
            />
            <p className="text-xs text-muted-foreground">
              Adds pacing delay at play time. The editor does not run this timer.
            </p>
          </div>
          <p className="text-xs text-muted-foreground">
            Emits: <strong>timer.completed</strong>
          </p>
        </div>
      ))}
      {timers.length === 0 ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="min-h-11"
          onClick={() => onAddTimer(beatId)}
        >
          Add attachment
        </Button>
      ) : null}
    </div>
  );
}