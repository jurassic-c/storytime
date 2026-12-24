import { parseDialogBeatBody } from "@storytime/schema";
import { MessageCircle } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";

import type { StoryGraphDocument } from "../story-document-types.js";
import {
  addDialogLineNode,
  removeDialogLineNode,
  reorderDialogNodes,
  updateDialogLineText,
} from "../story-graph-mutations.js";
import { ContainerGroup } from "../containers/container-group.js";

import { DialogLineCard } from "./dialog-line-card.js";

type DialogBeatEditorProps = {
  document: StoryGraphDocument;
  beatId: string;
  onDocumentChange: (next: StoryGraphDocument) => void;
  focusDialogNodeId?: string | null;
  focusToken?: number;
};

export function DialogBeatEditor({
  document,
  beatId,
  onDocumentChange,
  focusDialogNodeId = null,
  focusToken,
}: DialogBeatEditorProps) {
  const beat = document.beats.find((item) => item.id === beatId);
  const body = beat ? parseDialogBeatBody(beat) : null;
  const lineNodes = (body?.nodes ?? []).filter((node) => node.kind === "line");

  const [expandedId, setExpandedId] = useState<string | null>(
    lineNodes[0]?.id ?? null,
  );
  const [appliedFocusToken, setAppliedFocusToken] = useState<number | undefined>();
  const [dragFromLineIndex, setDragFromLineIndex] = useState<number | null>(null);
  const [reorderAnnouncement, setReorderAnnouncement] = useState("");

  useEffect(() => {
    if (focusDialogNodeId) {
      setExpandedId(focusDialogNodeId);
    }
    if (focusToken != null) {
      setAppliedFocusToken(focusToken);
    }
  }, [focusDialogNodeId, focusToken]);

  const effectiveExpanded =
    expandedId ?? lineNodes[lineNodes.length - 1]?.id ?? null;

  if (!beat || beat.kind !== "dialog" || !body) {
    return null;
  }

  const applyReorder = (fromLineIndex: number, toLineIndex: number) => {
    if (fromLineIndex === toLineIndex) {
      return;
    }
    onDocumentChange(reorderDialogNodes(document, beatId, fromLineIndex, toLineIndex));
    setReorderAnnouncement(`Dialog line moved to position ${toLineIndex + 1}`);
  };

  return (
    <ContainerGroup title="Conversation">
      <p className="mb-3 text-xs text-muted-foreground">
        Lines play in order. Story Player asks for <strong>Continue</strong> after each
        speech.
      </p>
      {lineNodes.length === 0 ? (
        <p className="mb-4 rounded-md border border-dashed px-4 py-5 text-center text-sm text-muted-foreground">
          No lines yet. Add a <strong>dialog line</strong> or end with a{" "}
          <strong>player choice</strong>.
        </p>
      ) : (
        <>
          <p className="sr-only" aria-live="polite">
            {reorderAnnouncement}
          </p>
          <ol className="space-y-3" aria-label="Dialog lines">
            {lineNodes.map((node, index) => (
              <li
                key={node.id}
                className="flex items-start gap-1"
                onDragOver={(event) => {
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "move";
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  if (dragFromLineIndex == null) {
                    return;
                  }
                  applyReorder(dragFromLineIndex, index);
                  setDragFromLineIndex(null);
                }}
              >
                <button
                  type="button"
                  draggable
                  className="mt-1 flex min-h-11 min-w-11 shrink-0 cursor-grab items-center justify-center rounded-md border border-border bg-muted/30 text-muted-foreground active:cursor-grabbing"
                  aria-label={`Reorder dialog line ${index + 1}`}
                  onDragStart={() => setDragFromLineIndex(index)}
                  onDragEnd={() => setDragFromLineIndex(null)}
                >
                  ⋮⋮
                </button>
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap justify-end gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="min-h-11 min-w-11 px-2"
                      aria-label={`Move line ${index + 1} up`}
                      disabled={index === 0}
                      onClick={() => applyReorder(index, index - 1)}
                    >
                      ↑
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="min-h-11 min-w-11 px-2"
                      aria-label={`Move line ${index + 1} down`}
                      disabled={index === lineNodes.length - 1}
                      onClick={() => applyReorder(index, index + 1)}
                    >
                      ↓
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="min-h-11"
                      aria-label={`Remove dialog line ${index + 1}`}
                      onClick={() => {
                        const next = removeDialogLineNode(document, beatId, node.id);
                        if (effectiveExpanded === node.id) {
                          const remaining = lineNodes.filter((line) => line.id !== node.id);
                          setExpandedId(remaining[Math.max(index - 1, 0)]?.id ?? null);
                        }
                        onDocumentChange(next);
                      }}
                    >
                      Remove
                    </Button>
                  </div>
                  <DialogLineCard
                    order={index + 1}
                    nodeId={node.id}
                    text={node.text}
                    expanded={effectiveExpanded === node.id}
                    onToggle={() => setExpandedId(node.id)}
                    requestTextareaFocus={
                      focusToken != null &&
                      appliedFocusToken === focusToken &&
                      focusDialogNodeId === node.id &&
                      effectiveExpanded === node.id
                    }
                    onTextChange={(text) => {
                      onDocumentChange(
                        updateDialogLineText(document, beatId, node.id, text),
                      );
                    }}
                  />
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
      <Button
        type="button"
        variant="secondary"
        size="sm"
        className="mt-4 min-h-11"
        onClick={() => {
          const next = addDialogLineNode(document, beatId);
          const nextBeat = next.beats.find((item) => item.id === beatId);
          const parsed = nextBeat ? parseDialogBeatBody(nextBeat) : null;
          const added = parsed?.nodes.filter((n) => n.kind === "line").at(-1);
          if (added?.kind === "line") {
            setExpandedId(added.id);
          }
          onDocumentChange(next);
        }}
      >
        <MessageCircle className="mr-2 size-4" aria-hidden />
        Add dialog line
      </Button>
      <p className="ending-mode-hint mt-4 text-xs text-muted-foreground">
        <strong>Ending:</strong> After the last line, the story follows your single{" "}
        <strong>Continue to → …</strong> path (like Narration).
      </p>
    </ContainerGroup>
  );
}