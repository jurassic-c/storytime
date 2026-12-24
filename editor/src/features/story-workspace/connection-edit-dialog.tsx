import type { StoryEffect } from "@storytime/schema";
import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { StoryEffectListEditor } from "@/features/story-workspace/story-effects/story-effect-list-editor";
import {
  GateConditionRows,
  gateSummaryLabel,
} from "@/features/story-workspace/story-effects/gate-condition-rows";
import { beatDisplayName } from "@/features/story-workspace/entity-display-name";
import {
  canMarkPathAsElse,
  siblingElsePathId,
} from "@/features/story-workspace/beat-path-connection-rules";
import { beatById } from "@/features/story-workspace/story-graph-mutations";
import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";

export type BeatPathConnectionPatch = {
  gates?: StoryGraphDocument["edges"]["beat"][number]["gates"];
  effects?: StoryEffect[];
  isElse?: true | undefined;
};

type ConnectionEditDialogProps = {
  open: boolean;
  document: StoryGraphDocument;
  pathId: string | null;
  onOpenChange: (open: boolean) => void;
  onSave: (pathId: string, patch: BeatPathConnectionPatch) => void;
};

function pathsEqual(a: BeatPathConnectionPatch, b: BeatPathConnectionPatch): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function ConnectionEditDialog({
  open,
  document,
  pathId,
  onOpenChange,
  onSave,
}: ConnectionEditDialogProps) {
  const path = pathId ? document.edges.beat.find((item) => item.id === pathId) : undefined;
  const fromBeat = path ? beatById(document, path.fromBeatId) : undefined;
  const toBeat = path?.toBeatId ? beatById(document, path.toBeatId) : undefined;
  const isChoicePath = path?.kind === "choice" || fromBeat?.kind === "choice";

  const [draft, setDraft] = useState<BeatPathConnectionPatch>({});
  const initialRef = useRef<BeatPathConnectionPatch>({});
  const summaryRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || !pathId) {
      return;
    }
    const pathForDraft = document.edges.beat.find((item) => item.id === pathId);
    if (!pathForDraft) {
      return;
    }
    const initial: BeatPathConnectionPatch = {
      gates: pathForDraft.gates,
      effects: pathForDraft.effects ?? [],
      isElse: pathForDraft.isElse === true ? true : undefined,
    };
    initialRef.current = initial;
    setDraft(initial);
    const frame = window.requestAnimationFrame(() => {
      summaryRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [document, open, pathId]);

  const dirty = useMemo(
  () => !pathsEqual(draft, initialRef.current),
  [draft],
  );

  const elsePolicy = pathId ? canMarkPathAsElse(document, pathId) : { allowed: true };
  const elseSiblingId = pathId ? siblingElsePathId(document, pathId) : undefined;

  const handleRequestClose = (nextOpen: boolean) => {
    if (!nextOpen && dirty) {
      const confirmed = window.confirm(
        "Discard unsaved connection changes?",
      );
      if (!confirmed) {
        return;
      }
    }
    onOpenChange(nextOpen);
  };

  const handleSave = () => {
    if (!pathId || !path) {
      return;
    }
    onSave(pathId, draft);
    onOpenChange(false);
  };

  if (!path) {
    return null;
  }

  const gateSummary = gateSummaryLabel(
    draft.isElse ? undefined : draft.gates,
    draft.isElse === true,
  );

  return (
    <Dialog open={open} onOpenChange={handleRequestClose}>
      <DialogContent
        className="flex max-h-[min(92dvh,48rem)] w-[min(100vw-1rem,42rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg"
        data-testid="connection-edit-dialog"
      >
        <DialogHeader className="space-y-1 border-b px-4 py-4">
          <DialogTitle>Edit connection</DialogTitle>
          <p className="text-sm text-muted-foreground">
            From <strong>{fromBeat ? beatDisplayName(fromBeat) : "—"}</strong>
            {fromBeat?.kind ? ` (${fromBeat.kind})` : null}
            {path.label ? (
              <>
                {" "}
                · {isChoicePath ? "Option" : "Path"}{" "}
                <strong>{path.label}</strong>
              </>
            ) : null}
            {toBeat ? (
              <>
                {" "}
                → <strong>{beatDisplayName(toBeat)}</strong>
              </>
            ) : null}
          </p>
        </DialogHeader>
        <div className="connection-edit-body min-h-0 flex-1 space-y-6 overflow-y-auto px-4 py-4">
          <section aria-labelledby="connection-gate-summary">
            <div
              ref={summaryRef}
              tabIndex={-1}
              id="connection-gate-summary"
              className="rounded-md border bg-muted/40 px-3 py-2 text-sm outline-none"
              aria-live="polite"
            >
              {gateSummary}
            </div>
          </section>
          <section aria-labelledby="connection-gates-heading">
            <h3 id="connection-gates-heading" className="mb-2 text-sm font-medium">
              Gates
            </h3>
            <GateConditionRows
              document={document}
              gates={draft.isElse ? undefined : draft.gates}
              disabled={draft.isElse === true}
              onGatesChange={(gates) => setDraft((current) => ({ ...current, gates }))}
              idPrefix="connection-gate"
            />
          </section>
          <div
            className="flex gap-2 rounded-md border p-3"
            aria-disabled={isChoicePath ? true : undefined}
          >
            <input
              id="connection-else"
              type="checkbox"
              className="mt-1 h-4 w-4"
              disabled={!elsePolicy.allowed}
              checked={draft.isElse === true}
              onChange={(event) => {
                const checked = event.target.checked;
                setDraft((current) =>
                  checked
                    ? { ...current, isElse: true, gates: undefined }
                    : { ...current, isElse: undefined },
                );
              }}
            />
            <Label htmlFor="connection-else" className="text-sm font-normal leading-snug">
              <span className="font-medium">Else / fallback</span>
              <br />
              {elsePolicy.reason ??
                "Take this path only when no other outgoing path's gates pass. Don't add gates on an Else path."}
            </Label>
          </div>
          {draft.isElse && elseSiblingId ? (
            <p className="text-sm text-muted-foreground" role="status">
              Saving will remove Else from the other path from this beat.
            </p>
          ) : null}
          <section aria-labelledby="connection-effects-heading">
            <h3 id="connection-effects-heading" className="mb-2 text-sm font-medium">
              Effects on this path
            </h3>
            <StoryEffectListEditor
              document={document}
              effects={draft.effects ?? []}
              listLabel="Effects on this path"
              description={
                isChoicePath
                  ? "Applied when the player takes this option (in order)."
                  : "Applied when play auto-traverses this path (in order)."
              }
              onEffectsChange={(effects) => setDraft((current) => ({ ...current, effects }))}
            />
          </section>
        </div>
        <DialogFooter className="border-t px-4 py-3 sm:justify-end">
          <Button type="button" variant="secondary" className="min-h-11" onClick={() => handleRequestClose(false)}>
            Cancel
          </Button>
          <Button type="button" className="min-h-11" onClick={handleSave}>
            Save connection
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}