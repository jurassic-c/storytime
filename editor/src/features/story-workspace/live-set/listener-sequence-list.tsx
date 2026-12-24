import {
  readListenerApplyEffects,
  readListenerFollowPathEdgeId,
  readListenerStateCondition,
  readLiveSetBody,
  readBeatListeners,
  readSceneRules,
  type LiveSetListener,
} from "@storytime/schema";
import { useCallback, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import {
  addBeatListener,
  addLiveSetListener,
  addSceneRuleListener,
  removeBeatListener,
  removeLiveSetListener,
  removeSceneRuleListener,
  reorderBeatListeners,
  reorderLiveSetListeners,
  reorderSceneRuleListeners,
} from "@/features/story-workspace/story-graph-mutations";

import { listenerSummaryLabel } from "./live-set-listener-inspector.js";

type ListenerSequenceListProps = {
  document: StoryGraphDocument;
  selectedListenerId?: string | null;
  onSelectListener?: (listenerId: string) => void;
  onDocumentChange: (next: StoryGraphDocument) => void;
} & (
  | { host: "liveSet"; beatId: string }
  | { host: "sceneRules"; sceneId: string }
  | { host: "beatListeners"; beatId: string }
);

function listenerHasActions(
  listener: LiveSetListener,
  host: ListenerSequenceListProps["host"],
): boolean {
  const hasFollowPath = readListenerFollowPathEdgeId(listener) != null;
  const hasApplyOrCondition =
    readListenerApplyEffects(listener).length > 0 ||
    readListenerStateCondition(listener) != null;
  if (host === "sceneRules" || host === "beatListeners") {
    return hasApplyOrCondition;
  }
  return hasFollowPath || hasApplyOrCondition;
}

export function ListenerSequenceList(props: ListenerSequenceListProps) {
  const { document, selectedListenerId = null, onSelectListener, onDocumentChange } = props;
  const host = props.host;

  const listeners = (() => {
    if (props.host === "liveSet") {
      const beat = document.beats.find((item) => item.id === props.beatId);
      return beat ? readLiveSetBody(beat).listeners : [];
    }
    if (props.host === "beatListeners") {
      const beat = document.beats.find((item) => item.id === props.beatId);
      return beat ? readBeatListeners(beat) : [];
    }
    const scene = document.scenes.find((item) => item.id === props.sceneId);
    return scene ? readSceneRules(scene) : [];
  })();

  const summaryHost =
    props.host === "liveSet"
      ? ({ kind: "liveSet" as const, liveSetBeatId: props.beatId })
      : props.host === "beatListeners"
        ? ({ kind: "beatListeners" as const, hostBeatId: props.beatId })
        : ({ kind: "sceneRules" as const });

  const scopeCopy =
    props.host === "liveSet"
      ? "Order here is follow-path precedence when play is on this Live Set. If more than one listener would follow a path, the last one wins."
      : props.host === "beatListeners"
        ? "Only while play is on this beat. Order here is the order effects run on the same event."
        : "Order here is the order effects run anywhere in this scene. Beat listeners on the active beat run first on the same event.";

  const emptyCopy =
    props.host === "liveSet"
      ? "No follow-path listeners yet."
      : props.host === "beatListeners"
        ? "No beat listeners yet."
        : "No scene rules yet.";

  const [dragFromIndex, setDragFromIndex] = useState<number | null>(null);
  const [reorderAnnouncement, setReorderAnnouncement] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<LiveSetListener | null>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const announceReorder = useCallback(
    (fromIndex: number, toIndex: number) => {
      setReorderAnnouncement(
        `Listener ${fromIndex + 1} moved to position ${toIndex + 1}. Order is ${toIndex + 1} of ${listeners.length}.`,
      );
    },
    [listeners.length],
  );

  const applyReorder = useCallback(
    (fromIndex: number, toIndex: number) => {
      if (fromIndex === toIndex) {
        return;
      }
      let next = document;
      if (props.host === "liveSet") {
        next = reorderLiveSetListeners(document, props.beatId, fromIndex, toIndex);
      } else if (props.host === "beatListeners") {
        next = reorderBeatListeners(document, props.beatId, fromIndex, toIndex);
      } else {
        next = reorderSceneRuleListeners(document, props.sceneId, fromIndex, toIndex);
      }
      onDocumentChange(next);
      announceReorder(fromIndex, toIndex);
    },
    [announceReorder, document, props.host, onDocumentChange],
  );

  const removeListener = (listenerId: string) => {
    let next = document;
    if (props.host === "liveSet") {
      next = removeLiveSetListener(document, props.beatId, listenerId);
    } else if (props.host === "beatListeners") {
      next = removeBeatListener(document, props.beatId, listenerId);
    } else {
      next = removeSceneRuleListener(document, props.sceneId, listenerId);
    }
    onDocumentChange(next);
  };

  const handleDeleteConfirmed = () => {
    if (!deleteTarget) {
      return;
    }
    removeListener(deleteTarget.id);
    setDeleteTarget(null);
  };

  const addListener = () => {
    if (props.host === "liveSet") {
      const { document: next, listenerId } = addLiveSetListener(document, props.beatId);
      onDocumentChange(next);
      onSelectListener?.(listenerId);
      return;
    }
    if (props.host === "beatListeners") {
      const { document: next, listenerId } = addBeatListener(document, props.beatId);
      onDocumentChange(next);
      onSelectListener?.(listenerId);
      return;
    }
    const { document: next, listenerId } = addSceneRuleListener(document, props.sceneId);
    onDocumentChange(next);
    onSelectListener?.(listenerId);
  };

  const moveSelection = (direction: -1 | 1) => {
    if (!selectedListenerId || listeners.length === 0) {
      return;
    }
    const currentIndex = listeners.findIndex((item) => item.id === selectedListenerId);
    if (currentIndex < 0) {
      return;
    }
    const nextIndex = currentIndex + direction;
    if (nextIndex < 0 || nextIndex >= listeners.length) {
      return;
    }
    onSelectListener?.(listeners[nextIndex]!.id);
  };

  const deleteDialogTitle =
    props.host === "liveSet"
      ? "Delete listener?"
      : props.host === "beatListeners"
        ? "Delete this beat listener?"
        : "Delete this scene rule?";
  const deleteDialogDescription =
    props.host === "liveSet"
      ? "This listener has follow path, apply effects, or state condition nodes. Deleting it cannot be undone."
      : props.host === "beatListeners"
        ? "This removes the listener from this beat. You can undo before saving."
        : "This removes the listener from the scene. You can undo before saving.";

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">{scopeCopy}</p>
      <button
        type="button"
        className="min-h-11 w-full rounded-md border border-border bg-background px-3 py-2 text-sm font-medium hover:bg-muted/40"
        onClick={addListener}
      >
        Add listener
      </button>
      <div className="sr-only" aria-live="polite">
        {reorderAnnouncement}
      </div>
      {listeners.length === 0 ? (
        <p className="text-sm text-muted-foreground">{emptyCopy}</p>
      ) : (
        <ul
          ref={listRef}
          className="space-y-1 text-sm"
          aria-label="Listener sequence"
          tabIndex={props.host === "liveSet" ? 0 : undefined}
          onKeyDown={
            props.host === "liveSet"
              ? (event) => {
                  if (event.key === "ArrowDown") {
                    event.preventDefault();
                    moveSelection(1);
                  }
                  if (event.key === "ArrowUp") {
                    event.preventDefault();
                    moveSelection(-1);
                  }
                }
              : undefined
          }
        >
          {listeners.map((listener, index) => {
            const summary = listenerSummaryLabel(document, summaryHost, listener);
            const reorderLabel = `Reorder listener ${index + 1}: ${summary}`;
            const selectLabel = `Select listener ${index + 1}: ${summary}`;
            const isSelected = selectedListenerId === listener.id;
            const needsAction =
              props.host === "sceneRules" && !listenerHasActions(listener, host);
            return (
              <li
                key={listener.id}
                className="flex items-stretch gap-1 rounded-md border border-transparent hover:border-border"
                onDragOver={(event) => {
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "move";
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  if (dragFromIndex == null) {
                    return;
                  }
                  applyReorder(dragFromIndex, index);
                  setDragFromIndex(null);
                }}
              >
                <button
                  type="button"
                  draggable
                  className="flex min-h-11 min-w-11 shrink-0 cursor-grab items-center justify-center rounded-md border border-border bg-muted/30 text-muted-foreground active:cursor-grabbing"
                  aria-label={reorderLabel}
                  onDragStart={() => setDragFromIndex(index)}
                  onDragEnd={() => setDragFromIndex(null)}
                >
                  ⋮⋮
                </button>
                <button
                  type="button"
                  className={`min-h-11 flex-1 rounded-md px-2 text-left underline-offset-2 hover:bg-muted/40 hover:underline ${
                    isSelected ? "bg-muted/50 font-semibold text-foreground" : ""
                  }`}
                  aria-label={selectLabel}
                  aria-current={isSelected ? "true" : undefined}
                  onClick={() => onSelectListener?.(listener.id)}
                >
                  {props.host === "liveSet" ? (
                    `Listener ${index + 1}: ${summary}`
                  ) : (
                    <>
                      <span className="font-medium">{summary}</span>
                      {needsAction ? (
                        <span className="mt-0.5 block text-xs text-amber-700">Needs action</span>
                      ) : null}
                    </>
                  )}
                </button>
                <button
                  type="button"
                  className="min-h-11 shrink-0 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted/40 hover:text-destructive"
                  aria-label={`Delete listener ${index + 1}: ${summary}`}
                  onClick={() => {
                    if (props.host === "sceneRules" || listenerHasActions(listener, host)) {
                      setDeleteTarget(listener);
                      return;
                    }
                    removeListener(listener.id);
                  }}
                >
                  Delete
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {selectedListenerId && props.host === "liveSet" ? (
        <div className="pt-1">
          <Button
            type="button"
            variant="outline"
            className="min-h-11 w-full"
            onClick={() => {
              const listener = listeners.find((item) => item.id === selectedListenerId);
              if (!listener) {
                return;
              }
              if (listenerHasActions(listener, host)) {
                setDeleteTarget(listener);
                return;
              }
              removeListener(listener.id);
            }}
          >
            Delete listener
          </Button>
        </div>
      ) : null}
      <Dialog open={deleteTarget != null} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="gap-0 p-0">
          <DialogHeader className="border-b border-border px-6 py-4">
            <DialogTitle>{deleteDialogTitle}</DialogTitle>
            <DialogDescription>{deleteDialogDescription}</DialogDescription>
          </DialogHeader>
          <DialogBody className="px-6 py-4 text-sm text-muted-foreground">
            {deleteTarget ? listenerSummaryLabel(document, summaryHost, deleteTarget) : null}
          </DialogBody>
          <DialogFooter className="border-t border-border px-6 py-4">
            <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" onClick={handleDeleteConfirmed}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}