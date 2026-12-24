import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { Button } from "@/components/ui/button";

import { setDisplayName } from "../entity-display-name.js";
import type { StoryGraphDocument } from "../story-document-types.js";
import {
  attachCharacterToScene,
  createCharacterAndAttach,
  detachCharacterFromScene,
  dismissPlacementEmphasisBanner,
  hasValidActiveSet,
  isCharacterPresentOnSetAtPlayStart,
  listStoryCharacters,
  sceneAttachedCharacterRows,
  sceneAttachedSets,
  getCharacterSetPlayStartLocationId,
  listLocationsOnSet,
  setCharacterSetPlayStartLocation,
  setCharacterSetPlayStartPresence,
  shouldShowPlacementEmphasisBanner,
} from "../story-graph-mutations.js";
import type { ValidationIssueView } from "../validation-drawer.js";
import type { PlayStartValidationFocus } from "../validation-issue-focus.js";
import { AttachCharacterDialog } from "./attach-character-dialog.js";
import { ContainerGroup } from "./container-group.js";
import {
  CreateCharacterDialog,
  createCharacterDialogSceneLabel,
} from "./create-character-dialog.js";
import {
  buildCharacterEditorPath,
  type CharacterEditorReturnTo,
} from "../workspace-navigation.js";

type SceneCharactersPanelProps = {
  document: StoryGraphDocument;
  sceneId: string;
  storyId?: string;
  beatId?: string;
  onDocumentChange: (next: StoryGraphDocument) => void;
  surface?: "scene-graph" | "beat-editor";
  placementEmphasisActiveSetId?: string | null;
  onDismissPlacementEmphasis?: () => void;
  validationWarnings?: ValidationIssueView[];
  validationFocusPlayStart?: PlayStartValidationFocus | null;
};

const PLAY_START_SLOT_ISSUE_CODES = new Set([
  "SLOT_WITHOUT_PRESENCE",
  "DANGLING_LOCATION_ON_SET",
]);

function playStartSlotIssueForCharacter(
  warnings: ValidationIssueView[],
  sceneId: string,
  characterId: string,
  setId: string,
): ValidationIssueView | undefined {
  return warnings.find(
    (issue) =>
      PLAY_START_SLOT_ISSUE_CODES.has(issue.code) &&
      issue.sceneId === sceneId &&
      issue.characterId === characterId &&
      issue.setId === setId,
  );
}

export function SceneCharactersPanel({
  document,
  sceneId,
  storyId,
  beatId,
  onDocumentChange,
  surface = "scene-graph",
  placementEmphasisActiveSetId = null,
  onDismissPlacementEmphasis,
  validationWarnings = [],
  validationFocusPlayStart = null,
}: SceneCharactersPanelProps) {
  const navigate = useNavigate();
  const presenceScopeId = useId();
  const locationHintId = useId();
  const [createOpen, setCreateOpen] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const scene = document.scenes.find((item) => item.id === sceneId);
  const attachedSets = useMemo(
    () => sceneAttachedSets(document, sceneId),
    [document, sceneId],
  );
  const activeSetId = scene?.activeSetId ?? undefined;
  const presenceEnabled =
    attachedSets.length > 0 && scene != null && hasValidActiveSet(document, scene);

  const defaultContextSetId =
    activeSetId && attachedSets.some((set) => set.id === activeSetId)
      ? activeSetId
      : attachedSets[0]?.id;

  const [contextSetId, setContextSetId] = useState(defaultContextSetId ?? "");
  const lastEmphasisContextSetIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (
      placementEmphasisActiveSetId &&
      placementEmphasisActiveSetId !== lastEmphasisContextSetIdRef.current &&
      attachedSets.some((set) => set.id === placementEmphasisActiveSetId)
    ) {
      lastEmphasisContextSetIdRef.current = placementEmphasisActiveSetId;
      setContextSetId(placementEmphasisActiveSetId);
      return;
    }
    if (!placementEmphasisActiveSetId) {
      lastEmphasisContextSetIdRef.current = null;
    }
    if (
      defaultContextSetId &&
      (!contextSetId || !attachedSets.some((set) => set.id === contextSetId))
    ) {
      setContextSetId(defaultContextSetId);
    }
  }, [attachedSets, contextSetId, defaultContextSetId, placementEmphasisActiveSetId]);

  useEffect(() => {
    if (!validationFocusPlayStart) {
      return;
    }
    const { setId, characterId } = validationFocusPlayStart;
    if (attachedSets.some((set) => set.id === setId)) {
      setContextSetId(setId);
    }
    window.requestAnimationFrame(() => {
      const locationSelect = document.getElementById(
        `${presenceScopeId}-location-${characterId}`,
      );
      locationSelect?.focus();
    });
  }, [attachedSets, presenceScopeId, validationFocusPlayStart]);

  const contextSet = attachedSets.find((set) => set.id === contextSetId);
  const contextSetName = contextSet ? setDisplayName(contextSet) : "";

  const showEmphasisBanner =
    surface === "scene-graph" &&
    shouldShowPlacementEmphasisBanner(
      storyId ?? "",
      sceneId,
      activeSetId,
      placementEmphasisActiveSetId,
    );

  const rows = useMemo(
    () => sceneAttachedCharacterRows(document, sceneId),
    [document, sceneId],
  );
  const libraryCharacters = listStoryCharacters(document);
  const attachExistingEnabled = libraryCharacters.length > 0;
  const attachedCharacterIds = scene?.attachedCharacterIds ?? [];

  const characterReturnTo = (): CharacterEditorReturnTo | undefined => {
    if (surface === "beat-editor" && beatId) {
      return { kind: "beat", beatId };
    }
    if (surface === "scene-graph") {
      return { kind: "scene-graph" };
    }
    return undefined;
  };

  const openCharacterEditor = (
    characterRowId: string,
    options?: { focusCharacterName?: boolean },
  ) => {
    if (!storyId) {
      return;
    }
    navigate(buildCharacterEditorPath(storyId, sceneId, characterRowId), {
      state: {
        returnTo: characterReturnTo(),
        ...(options?.focusCharacterName ? { focusCharacterName: true } : {}),
      },
    });
  };

  const handleCreate = (input: { name: string; id: string; idOverride: boolean }) => {
    const next = createCharacterAndAttach(document, sceneId, input);
    onDocumentChange(next);
    openCharacterEditor(input.id.trim(), { focusCharacterName: true });
  };

  const handleAttach = (characterId: string) => {
    const next = attachCharacterToScene(document, sceneId, characterId);
    onDocumentChange(next);
  };

  const handleDetach = (characterId: string) => {
    const next = detachCharacterFromScene(document, sceneId, characterId);
    onDocumentChange(next);
  };

  const handlePresenceChange = (characterId: string, present: boolean) => {
    if (!contextSetId) {
      return;
    }
    const next = setCharacterSetPlayStartPresence(
      document,
      sceneId,
      characterId,
      contextSetId,
      present,
    );
    onDocumentChange(next);
  };

  const handleLocationChange = (characterId: string, nextLocationId: string) => {
    if (!contextSetId) {
      return;
    }
    const locationId = nextLocationId.length ? nextLocationId : null;
    const next = setCharacterSetPlayStartLocation(
      document,
      sceneId,
      characterId,
      contextSetId,
      locationId,
    );
    onDocumentChange(next);
  };

  const contextSetLocations = useMemo(
    () => (contextSetId ? listLocationsOnSet(document, contextSetId) : []),
    [contextSetId, document],
  );

  const handleDismissEmphasis = () => {
    if (storyId && activeSetId) {
      dismissPlacementEmphasisBanner(storyId, sceneId, activeSetId);
    }
    onDismissPlacementEmphasis?.();
  };

  const sceneLabel = createCharacterDialogSceneLabel(scene);

  const emphasisSetName =
    attachedSets.find((set) => set.id === placementEmphasisActiveSetId) != null
      ? setDisplayName(
          attachedSets.find((set) => set.id === placementEmphasisActiveSetId)!,
        )
      : "";

  return (
    <ContainerGroup title="Characters">
      <p className="text-xs text-muted-foreground">
        This scene · cast is shared across the story
      </p>
      {surface === "beat-editor" ? (
        <p className="text-xs text-muted-foreground">
          Same cast as this scene. Changes apply to{" "}
          <strong className="font-medium text-foreground">{sceneLabel}</strong>, not only this beat.
        </p>
      ) : null}

      {showEmphasisBanner && emphasisSetName ? (
        <div
          className="placement-emphasis-banner mb-3 flex gap-2 rounded-md border border-primary/30 bg-primary/5 p-3 text-sm"
          role="status"
          aria-labelledby={`${presenceScopeId}-emphasis`}
        >
          <p id={`${presenceScopeId}-emphasis`} className="min-w-0 flex-1 leading-snug">
            <strong className="font-medium text-foreground">
              Active set is now {emphasisSetName}.
            </strong>{" "}
            Presence on other sets is unchanged—this panel now defaults to that set.
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-auto shrink-0 px-2 text-xs"
            aria-label="Dismiss active set emphasis notice"
            onClick={handleDismissEmphasis}
          >
            Dismiss
          </Button>
        </div>
      ) : null}

      {attachedSets.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Attach a set in <strong className="font-medium text-foreground">Sets</strong> to configure
          play-start presence.
        </p>
      ) : (
        <div className="space-y-2">
          <div className="space-y-1">
            <label htmlFor={`${presenceScopeId}-set-context`} className="text-xs font-medium">
              Set context
            </label>
            <select
              id={`${presenceScopeId}-set-context`}
              className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm"
              aria-describedby={`${presenceScopeId}-scope`}
              value={contextSetId}
              disabled={!presenceEnabled}
              onChange={(event) => setContextSetId(event.target.value)}
            >
              {attachedSets.map((set) => {
                const label = setDisplayName(set);
                const isActive = set.id === activeSetId;
                return (
                  <option key={set.id} value={set.id}>
                    {isActive ? `${label} (active)` : label}
                  </option>
                );
              })}
            </select>
          </div>
          <p id={`${presenceScopeId}-scope`} className="text-xs text-muted-foreground">
            Play start · presence and optional location for{" "}
            <strong className="font-medium text-foreground">{contextSetName || "this set"}</strong>
          </p>
        </div>
      )}

      {rows.length === 0 ? (
        <div className="rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground">
          <strong className="text-foreground">No characters on this scene yet.</strong> Create a
          character to add them to your story library and attach them here, or attach one you
          already created in another scene.
        </div>
      ) : (
        <ul
          className="space-y-2"
          aria-label="Characters attached to this scene with play-start presence"
        >
          {rows.map((row) => {
            const displayName = row.isOrphan
              ? "Unknown character"
              : setDisplayName(row.character!);
            const groupLabel = row.isOrphan
              ? `Unknown character ${row.id}`
              : displayName;
            const isPresent =
              contextSetId.length > 0 &&
              isCharacterPresentOnSetAtPlayStart(document, sceneId, row.id, contextSetId);
            const presenceCheckboxId = `${presenceScopeId}-present-${row.id}`;
            const locationSelectId = `${presenceScopeId}-location-${row.id}`;
            const selectedLocationId =
              contextSetId.length > 0
                ? getCharacterSetPlayStartLocationId(document, sceneId, row.id, contextSetId) ?? ""
                : "";
            const slotIssue =
              contextSetId.length > 0
                ? playStartSlotIssueForCharacter(
                    validationWarnings,
                    sceneId,
                    row.id,
                    contextSetId,
                  )
                : undefined;
            const locationHelperId = `${locationHintId}-${row.id}`;
            return (
              <li key={row.id}>
                <div
                  className={`flex min-w-0 items-start gap-2 rounded-md border px-2 py-2 text-sm ${
                    row.isOrphan ? "border-destructive/30 bg-destructive/5" : "border-border"
                  }`}
                  role="group"
                  aria-label={groupLabel}
                  onDoubleClick={() => {
                    if (!row.isOrphan) {
                      openCharacterEditor(row.id);
                    }
                  }}
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <span className="block break-words font-medium leading-snug">
                      {displayName}
                    </span>
                    <span className="block break-all font-mono text-xs text-muted-foreground">
                      {row.id}
                    </span>
                    {row.isOrphan ? (
                      <span className="mt-1 inline-block rounded-full bg-destructive/10 px-2 py-0.5 text-[0.625rem] font-semibold uppercase tracking-wide text-destructive">
                        Missing from library
                      </span>
                    ) : null}
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        id={presenceCheckboxId}
                        type="checkbox"
                        className="size-4 shrink-0"
                        checked={isPresent}
                        disabled={!presenceEnabled || row.isOrphan}
                        onChange={(event) =>
                          handlePresenceChange(row.id, event.target.checked)
                        }
                      />
                      <label
                        htmlFor={presenceCheckboxId}
                        className="text-xs font-medium leading-snug"
                      >
                        Present on set
                      </label>
                    </div>
                    <div className="space-y-0.5">
                      <label htmlFor={locationSelectId} className="text-xs text-muted-foreground">
                        Location on this set
                      </label>
                      <select
                        id={locationSelectId}
                        className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm disabled:cursor-not-allowed disabled:opacity-70"
                        disabled={!presenceEnabled || row.isOrphan || !isPresent}
                        aria-invalid={slotIssue ? true : undefined}
                        aria-describedby={locationHelperId}
                        value={selectedLocationId}
                        onChange={(event) => handleLocationChange(row.id, event.target.value)}
                      >
                        <option value="">None</option>
                        {selectedLocationId &&
                        !contextSetLocations.some((location) => location.id === selectedLocationId)
                          ? (
                            <option value={selectedLocationId}>{selectedLocationId}</option>
                          )
                          : null}
                        {contextSetLocations.map((location) => (
                          <option key={location.id} value={location.id}>
                            {location.name?.trim() || location.id}
                          </option>
                        ))}
                      </select>
                      <p
                        id={locationHelperId}
                        className="text-[0.6875rem] leading-relaxed text-muted-foreground"
                      >
                        {slotIssue ? (
                          slotIssue.message
                        ) : isPresent ? (
                          <>
                            Optional spot on this set at play start. Leave{" "}
                            <strong className="font-medium text-foreground">None</strong> for on set
                            without a named location.
                          </>
                        ) : (
                          <>
                            Enable{" "}
                            <strong className="font-medium text-foreground">Present on set</strong>{" "}
                            to pick a location on this set.
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-stretch gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-auto min-h-9 justify-start px-2 text-xs underline-offset-2 hover:underline"
                      disabled={row.isOrphan || !storyId}
                      title={
                        row.isOrphan
                          ? "This ID is not in the story library"
                          : !storyId
                            ? undefined
                            : `Edit ${displayName}`
                      }
                      aria-label={
                        row.isOrphan
                          ? "Edit unavailable — missing from library"
                          : `Edit ${displayName}`
                      }
                      onClick={() => openCharacterEditor(row.id)}
                    >
                      Edit
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-auto min-h-9 justify-start px-2 text-xs text-destructive underline-offset-2 hover:text-destructive hover:underline"
                      aria-label={
                        row.isOrphan
                          ? `Detach unknown character ${row.id} from this scene`
                          : `Detach ${displayName} from this scene`
                      }
                      onClick={() => handleDetach(row.id)}
                    >
                      Detach
                    </Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {attachedSets.length > 0 && presenceEnabled ? (
        <p className="text-[0.6875rem] leading-relaxed text-muted-foreground">
          Set whether each character is <strong className="font-medium text-foreground">on stage</strong>{" "}
          for each attached set at play start. Switch{" "}
          <strong className="font-medium text-foreground">Set context</strong> to configure off-camera
          sets without changing the active set.
        </p>
      ) : null}

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="button" variant="outline" size="sm" onClick={() => setCreateOpen(true)}>
          Create character
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!attachExistingEnabled}
          title={attachExistingEnabled ? undefined : "No characters in this story yet"}
          onClick={() => setAttachOpen(true)}
        >
          Attach existing character
        </Button>
      </div>
      <CreateCharacterDialog
        open={createOpen}
        storyTitle={document.title}
        sceneName={createCharacterDialogSceneLabel(scene)}
        existingCharacterIds={libraryCharacters.map((character) => character.id)}
        onOpenChange={setCreateOpen}
        onCreate={handleCreate}
      />
      <AttachCharacterDialog
        open={attachOpen}
        libraryCharacters={libraryCharacters}
        attachedCharacterIds={attachedCharacterIds}
        onOpenChange={setAttachOpen}
        onAttach={handleAttach}
        onRequestCreateCharacter={() => setCreateOpen(true)}
      />
    </ContainerGroup>
  );
}

export function charactersAccordionSummary(
  document: StoryGraphDocument,
  sceneId: string,
): string {
  const rows = sceneAttachedCharacterRows(document, sceneId);
  if (rows.length === 1) {
    const row = rows[0]!;
    if (row.isOrphan) {
      return "Characters — 1 attached";
    }
    return `Characters — ${setDisplayName(row.character!)}`;
  }
  if (rows.length > 1) {
    return `Characters — ${rows.length} attached`;
  }
  return "Characters";
}