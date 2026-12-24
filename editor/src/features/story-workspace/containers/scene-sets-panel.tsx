import { useId, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { StoryGraphDocument } from "../story-document-types.js";
import { setDisplayName } from "../entity-display-name.js";
import {
  attachSetToScene,
  createSetAndAttach,
  detachSetFromScene,
  listStorySets,
  sceneAttachedSets,
  setSceneActiveSet,
} from "../story-graph-mutations.js";
import { buildSetEditorPath } from "../workspace-navigation.js";
import { AttachSetDialog } from "./attach-set-dialog.js";
import { ContainerGroup } from "./container-group.js";
import { CreateSetDialog, createSetDialogSceneLabel } from "./create-set-dialog.js";

type SceneSetsPanelProps = {
  document: StoryGraphDocument;
  sceneId: string;
  storyId?: string;
  onDocumentChange: (next: StoryGraphDocument) => void;
  onAuthoredActiveSetChanged?: (setId: string) => void;
};

export function SceneSetsPanel({
  document,
  sceneId,
  storyId,
  onDocumentChange,
  onAuthoredActiveSetChanged,
}: SceneSetsPanelProps) {
  const navigate = useNavigate();
  const activeFieldsetId = useId();
  const [createOpen, setCreateOpen] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [detachTarget, setDetachTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const scene = document.scenes.find((item) => item.id === sceneId);
  const attached = useMemo(
    () => sceneAttachedSets(document, sceneId),
    [document, sceneId],
  );
  const librarySets = listStorySets(document);
  const attachExistingEnabled = librarySets.length > 0;
  const activeSetId = scene?.activeSetId;

  const openSetEditor = (setId: string, options?: { focusSetName?: boolean }) => {
    if (!storyId) {
      return;
    }
    navigate(buildSetEditorPath(storyId, sceneId, setId), {
      state: options?.focusSetName ? { focusSetName: true } : undefined,
    });
  };

  const handleCreate = (input: { name: string; id: string; idOverride: boolean }) => {
    const next = createSetAndAttach(document, sceneId, input);
    onDocumentChange(next);
    openSetEditor(input.id.trim(), { focusSetName: true });
  };

  const handleAttach = (setId: string) => {
    const next = attachSetToScene(document, sceneId, setId);
    onDocumentChange(next);
  };

  const handleActiveChange = (setId: string) => {
    const previousActive = activeSetId;
    const next = setSceneActiveSet(document, sceneId, setId);
    onDocumentChange(next);
    const nextActive = next.scenes.find((item) => item.id === sceneId)?.activeSetId;
    if (nextActive && nextActive !== previousActive) {
      onAuthoredActiveSetChanged?.(nextActive);
    }
  };

  const applyDetach = (setId: string) => {
    const previousActive = activeSetId;
    const next = detachSetFromScene(document, sceneId, setId);
    onDocumentChange(next);
    const nextActive = next.scenes.find((item) => item.id === sceneId)?.activeSetId;
    if (nextActive && nextActive !== previousActive) {
      onAuthoredActiveSetChanged?.(nextActive);
    }
  };

  const requestDetach = (set: { id: string; name?: string; title?: string }) => {
    const displayName = setDisplayName(set);
    if (attached.length <= 1) {
      setDetachTarget({ id: set.id, name: displayName });
      return;
    }
    applyDetach(set.id);
  };

  const confirmDetach = () => {
    if (!detachTarget) {
      return;
    }
    applyDetach(detachTarget.id);
    setDetachTarget(null);
  };

  return (
    <ContainerGroup title="Sets">
      <p className="text-xs text-muted-foreground">
        This scene · catalog is shared across the story
      </p>
      {attached.length === 0 ? (
        <div className="rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground">
          <strong className="text-foreground">No sets on this scene yet.</strong> Create a set to
          add it to your story library and attach it here, or attach one you already created in
          another scene.
        </div>
      ) : (
        <fieldset
          className="min-w-0 border-0 p-0"
          aria-labelledby={`${activeFieldsetId}-legend`}
        >
          <legend
            id={`${activeFieldsetId}-legend`}
            className="sr-only"
          >
            Active set for this scene
          </legend>
          <ul className="space-y-2" aria-label="Sets attached to this scene">
            {attached.map((set) => {
              const isActive = activeSetId === set.id;
              const radioId = `${activeFieldsetId}-active-${set.id}`;
              const displayName = setDisplayName(set);
              return (
                <li key={set.id}>
                  <div
                    className={`flex min-w-0 items-start gap-2 rounded-md border px-2 py-2 text-sm ${
                      isActive ? "border-primary/40 bg-primary/5" : "border-border"
                    }`}
                    onDoubleClick={() => openSetEditor(set.id)}
                  >
                    <input
                      id={radioId}
                      type="radio"
                      name={`${activeFieldsetId}-active-set`}
                      className="mt-1 size-4 shrink-0"
                      checked={isActive}
                      aria-label={
                        isActive
                          ? `Active set: ${displayName}`
                          : `Make ${displayName} active`
                      }
                      onChange={() => handleActiveChange(set.id)}
                    />
                    <label
                      htmlFor={radioId}
                      className="min-w-0 flex-1 cursor-pointer space-y-0.5"
                    >
                      <span className="block break-words font-medium leading-snug">
                        {displayName}
                      </span>
                      <span className="block break-all font-mono text-xs text-muted-foreground">
                        {set.id}
                      </span>
                      {isActive ? (
                        <span className="mt-1 inline-block rounded-full bg-primary/10 px-2 py-0.5 text-[0.625rem] font-semibold uppercase tracking-wide text-primary">
                          Active
                        </span>
                      ) : null}
                    </label>
                    <div className="flex shrink-0 flex-col items-stretch gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-auto min-h-9 justify-start px-2 text-xs underline-offset-2 hover:underline"
                        onClick={() => openSetEditor(set.id)}
                      >
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-auto min-h-9 justify-start px-2 text-xs text-destructive underline-offset-2 hover:text-destructive hover:underline"
                        aria-label={`Detach ${displayName} from this scene`}
                        onClick={() => requestDetach(set)}
                      >
                        Detach
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </fieldset>
      )}
      {attached.length > 0 ? (
        <p className="text-[0.6875rem] leading-relaxed text-muted-foreground">
          Double-click a set or choose <strong>Edit</strong> to change name and ID. Only attached
          sets can be active. Attach more than one set per scene to prepare for in-scene stage
          changes later; beat-level switching is not in this release.
        </p>
      ) : null}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="button" variant="outline" size="sm" onClick={() => setCreateOpen(true)}>
          Create set
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!attachExistingEnabled}
          title={
            attachExistingEnabled ? undefined : "No other sets in this story yet"
          }
          onClick={() => setAttachOpen(true)}
        >
          Attach existing set
        </Button>
      </div>
      <CreateSetDialog
        open={createOpen}
        storyTitle={document.title}
        sceneName={createSetDialogSceneLabel(scene)}
        existingSetIds={librarySets.map((set) => set.id)}
        onOpenChange={setCreateOpen}
        onCreate={handleCreate}
      />
      <AttachSetDialog
        open={attachOpen}
        librarySets={librarySets}
        attachedSetIds={scene?.attachedSetIds ?? []}
        onOpenChange={setAttachOpen}
        onAttach={handleAttach}
      />
      <Dialog
        open={detachTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDetachTarget(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Detach set from scene?</DialogTitle>
            <DialogDescription>
              This scene will have no sets until you attach one. Play stays blocked until every
              scene has a valid set.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDetachTarget(null)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" onClick={confirmDetach}>
              Detach
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ContainerGroup>
  );
}

export function setsAccordionSummary(
  document: StoryGraphDocument,
  sceneId: string,
): string {
  const scene = document.scenes.find((item) => item.id === sceneId);
  const attached = sceneAttachedSets(document, sceneId);
  const activeId = scene?.activeSetId;
  const active = attached.find((set) => set.id === activeId);
  if (active) {
    return `Sets — ${setDisplayName(active)} active`;
  }
  return "Sets";
}