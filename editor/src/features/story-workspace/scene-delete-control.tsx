import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";

import {
  DELETE_LAST_SCENE_REASON,
  DELETE_SCENE_FAILED_STATUS,
  sceneDeleteConfirmBody,
} from "./delete-copy.js";
import { DeleteConfirmDialog } from "./delete-confirm-dialog.js";
import type { StoryGraphDocument } from "./story-document-types.js";
import {
  deleteScene,
  successorSceneIdAfterDelete,
} from "./story-graph-mutations.js";

type SceneDeleteControlProps = {
  document: StoryGraphDocument;
  sceneId: string;
  onDocumentChange: (next: StoryGraphDocument) => void;
  onSceneDeleted?: (successorSceneId: string) => void;
  onFocusDisplayTitle?: () => void;
};

export function SceneDeleteControl({
  document,
  sceneId,
  onDocumentChange,
  onSceneDeleted,
  onFocusDisplayTitle,
}: SceneDeleteControlProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [failedStatus, setFailedStatus] = useState<string | null>(null);
  const blockedReasonId = `delete-scene-blocked-${sceneId}`;

  const blocked = document.scenes.length <= 1;

  const handleConfirm = () => {
    const next = deleteScene(document, sceneId);
    if (next === document) {
      setDialogOpen(false);
      setFailedStatus(DELETE_SCENE_FAILED_STATUS);
      window.requestAnimationFrame(() => {
        triggerRef.current?.focus();
      });
      return;
    }
    const successor = successorSceneIdAfterDelete(document, sceneId);
    if (!successor) {
      setDialogOpen(false);
      setFailedStatus(DELETE_SCENE_FAILED_STATUS);
      window.requestAnimationFrame(() => {
        triggerRef.current?.focus();
      });
      return;
    }
    onDocumentChange(next);
    setDialogOpen(false);
    setFailedStatus(null);
    onSceneDeleted?.(successor);
    onFocusDisplayTitle?.();
  };

  return (
    <>
      <div className="border-t pt-4">
        <Button
          ref={triggerRef}
          type="button"
          variant="ghost"
          className="min-h-11 w-full"
          data-testid="delete-scene"
          disabled={blocked}
          aria-describedby={blocked ? blockedReasonId : undefined}
          onClick={() => {
            setFailedStatus(null);
            setDialogOpen(true);
          }}
        >
          Delete scene
        </Button>
        {blocked ? (
          <p
            id={blockedReasonId}
            className="mt-2 text-sm text-muted-foreground"
            data-testid="delete-blocked-reason"
          >
            {DELETE_LAST_SCENE_REASON}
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
        kind="scene"
        body={sceneDeleteConfirmBody(document, sceneId)}
        returnFocusRef={triggerRef}
        onOpenChange={setDialogOpen}
        onConfirm={handleConfirm}
      />
    </>
  );
}