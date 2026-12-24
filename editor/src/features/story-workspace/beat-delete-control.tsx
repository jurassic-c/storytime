import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";

import {
  DELETE_BEAT_FAILED_STATUS,
  DELETE_LAST_BEAT_REASON,
  beatDeleteConfirmBody,
} from "./delete-copy.js";
import { DeleteConfirmDialog } from "./delete-confirm-dialog.js";
import type { StoryGraphDocument } from "./story-document-types.js";
import {
  beatsForScene,
  deleteBeat,
  successorBeatIdAfterDelete,
} from "./story-graph-mutations.js";

type BeatDeleteControlProps = {
  document: StoryGraphDocument;
  beatId: string;
  onDocumentChange: (next: StoryGraphDocument) => void;
  onDeleted?: (successorBeatId: string) => void;
  onFocusHighlightedBeat?: () => void;
};

export function BeatDeleteControl({
  document,
  beatId,
  onDocumentChange,
  onDeleted,
  onFocusHighlightedBeat,
}: BeatDeleteControlProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [failedStatus, setFailedStatus] = useState<string | null>(null);
  const blockedReasonId = `delete-beat-blocked-${beatId}`;

  const beat = document.beats.find((item) => item.id === beatId);
  if (!beat) {
    return null;
  }

  const beatsInScene = beatsForScene(document, beat.sceneId);
  const blocked = beatsInScene.length <= 1;

  const handleConfirm = () => {
    const next = deleteBeat(document, beatId);
    if (next === document) {
      setDialogOpen(false);
      setFailedStatus(DELETE_BEAT_FAILED_STATUS);
      window.requestAnimationFrame(() => {
        triggerRef.current?.focus();
      });
      return;
    }
    const successor =
      successorBeatIdAfterDelete(document, beat.sceneId, beatId) ??
      next.scenes.find((scene) => scene.id === beat.sceneId)?.entryBeatId;
    if (!successor) {
      setDialogOpen(false);
      setFailedStatus(DELETE_BEAT_FAILED_STATUS);
      window.requestAnimationFrame(() => {
        triggerRef.current?.focus();
      });
      return;
    }
    onDocumentChange(next);
    setDialogOpen(false);
    setFailedStatus(null);
    onDeleted?.(successor);
    onFocusHighlightedBeat?.();
  };

  return (
    <>
      <div className="border-t pt-4">
        <Button
          ref={triggerRef}
          type="button"
          variant="ghost"
          className="min-h-11 w-full"
          data-testid="delete-beat"
          disabled={blocked}
          aria-describedby={blocked ? blockedReasonId : undefined}
          onClick={() => {
            setFailedStatus(null);
            setDialogOpen(true);
          }}
        >
          Delete beat
        </Button>
        {blocked ? (
          <p
            id={blockedReasonId}
            className="mt-2 text-sm text-muted-foreground"
            data-testid="delete-blocked-reason"
          >
            {DELETE_LAST_BEAT_REASON}
          </p>
        ) : null}
        {failedStatus ? (
          <p className="mt-2 text-sm text-muted-foreground" role="status" tabIndex={-1}>
            {failedStatus}
          </p>
        ) : null}
      </div>
      <DeleteConfirmDialog
        open={dialogOpen && !blocked}
        kind="beat"
        body={beatDeleteConfirmBody(document, beatId)}
        returnFocusRef={triggerRef}
        onOpenChange={setDialogOpen}
        onConfirm={handleConfirm}
      />
    </>
  );
}