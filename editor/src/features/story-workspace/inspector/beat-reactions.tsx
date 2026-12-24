import { defaultSetIdForAuthoring } from "@storytime/schema";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

import type { StoryGraphDocument, StoryReaction, StoryReactionDo } from "../story-document-types.js";
import {
  beatsForScene,
  ensureNonChoicePathToBeat,
  outgoingBeatPaths,
  setBeatReactions,
  timerAttachmentsForBeat,
} from "../story-graph-mutations.js";

const WHEN_OPTIONS = [
  { value: "beat.entered", label: "Beat enters" },
  { value: "scene.start", label: "Scene starts" },
  { value: "timer.completed", label: "Timer completes" },
  { value: "characterEnteredSet", label: "Character entered set" },
  { value: "characterLeftSet", label: "Character left set" },
  { value: "characterEnteredSetLocation", label: "Character enters location" },
] as const;

type ThenOption = {
  value: string;
  label: string;
};

type ThenOptionsConfig = {
  includeRevealContinue?: boolean;
  includeSyntheticInSceneTargets?: boolean;
  includeEnterLeave?: boolean;
};

function beatLabel(beat: StoryGraphDocument["beats"][number]): string {
  return beat.title?.trim().length ? beat.title : beat.id;
}

function sceneForBeat(document: StoryGraphDocument, beatId: string) {
  const beat = document.beats.find((item) => item.id === beatId);
  if (!beat) {
    return undefined;
  }
  return document.scenes.find((item) => item.id === beat.sceneId);
}

function setName(document: StoryGraphDocument, setId: string): string {
  const set = document.libraries.sets?.find((item) => item.id === setId);
  return set?.name ?? set?.title ?? setId;
}

function characterName(document: StoryGraphDocument, characterId: string): string {
  const character = document.libraries.characters?.find((item) => item.id === characterId);
  return character?.name ?? character?.title ?? characterId;
}

function defaultSetForBeat(document: StoryGraphDocument, beatId: string): string {
  const scene = sceneForBeat(document, beatId);
  if (!scene) {
    return "";
  }
  const resolved = defaultSetIdForAuthoring(document, scene.id, beatId);
  if (typeof resolved === "string") {
    return resolved;
  }
  if (resolved === null) {
    return "";
  }
  return scene.attachedSetIds?.[0] ?? "";
}

function locationsOnSet(document: StoryGraphDocument, setId: string) {
  return (
    document.libraries.sets?.find((item) => item.id === setId)?.locations ?? []
  );
}

function defaultEnterLeaveAction(
  document: StoryGraphDocument,
  beatId: string,
  op: "enterSet" | "leaveSet",
): StoryReactionDo {
  const characterId = document.libraries.characters?.[0]?.id ?? "";
  const defaultSet = defaultSetForBeat(document, beatId);
  return { op, characterId, setId: defaultSet };
}

function defaultMoveAction(document: StoryGraphDocument, beatId: string): StoryReactionDo {
  const characterId = document.libraries.characters?.[0]?.id ?? "";
  const setId = defaultSetForBeat(document, beatId);
  const locationId = locationsOnSet(document, setId)[0]?.id ?? "";
  return { op: "moveCharacterToLocation", characterId, setId, locationId };
}

function thenOptionsForBeat(
  document: StoryGraphDocument,
  beatId: string,
  config: ThenOptionsConfig = {},
): ThenOption[] {
  const {
    includeRevealContinue = true,
    includeSyntheticInSceneTargets = true,
    includeEnterLeave = true,
  } = config;
  const beat = document.beats.find((item) => item.id === beatId);
  const timers = timerAttachmentsForBeat(document, beatId);
  const paths = outgoingBeatPaths(document, beatId);
  const options: ThenOption[] = [];

  for (const timer of timers) {
    options.push({
      value: `startTimer:${timer.id}`,
      label: "Start timer → Timer on this beat",
    });
  }

  const targetsWithPath = new Set(
    paths.map((path) => path.toBeatId).filter((id): id is string => Boolean(id)),
  );

  for (const path of paths) {
    const targetBeat = document.beats.find((item) => item.id === path.toBeatId);
    const targetLabel = targetBeat ? beatLabel(targetBeat) : (path.toBeatId ?? "beat");
    const prefix = path.kind === "choice" ? "Go to" : "Continue to";
    options.push({
      value: `followEdge:${path.id}`,
      label: `${prefix} → ${targetLabel}`,
    });
  }

  if (includeSyntheticInSceneTargets && beat) {
    for (const target of beatsForScene(document, beat.sceneId)) {
      if (target.id === beatId || targetsWithPath.has(target.id)) {
        continue;
      }
      options.push({
        value: `goToBeat:${target.id}`,
        label: `Continue to → ${beatLabel(target)}`,
      });
    }
  }

  if (includeEnterLeave) {
    options.push({ value: "enterSet", label: "Enter set" });
    options.push({ value: "leaveSet", label: "Leave set" });
    options.push({
      value: "moveCharacterToLocation",
      label: "Move character → to location",
    });
  }

  if (includeRevealContinue) {
    options.push({
      value: "revealContinue",
      label: "Reveal Continue",
    });
  }

  return options;
}

function encodeAction(action: StoryReactionDo | undefined): string {
  if (!action) {
    return "";
  }
  if (action.op === "startTimer") {
    return `startTimer:${action.attachmentId}`;
  }
  if (action.op === "followEdge") {
    return `followEdge:${action.edgeId}`;
  }
  if (action.op === "enterSet") {
    return "enterSet";
  }
  if (action.op === "leaveSet") {
    return "leaveSet";
  }
  if (action.op === "moveCharacterToLocation") {
    return "moveCharacterToLocation";
  }
  return "revealContinue";
}

function encodeThen(reaction: StoryReaction): string {
  return encodeAction(reaction.do[0]);
}

function encodeOnContinue(reaction: StoryReaction): string {
  if (reaction.do[0]?.op !== "revealContinue") {
    return "";
  }
  return encodeAction(reaction.do[1]);
}

function decodeThenAction(
  value: string,
  document: StoryGraphDocument,
  beatId: string,
): StoryReactionDo {
  if (value === "revealContinue") {
    return { op: "revealContinue" };
  }
  if (value === "enterSet") {
    return defaultEnterLeaveAction(document, beatId, "enterSet");
  }
  if (value === "leaveSet") {
    return defaultEnterLeaveAction(document, beatId, "leaveSet");
  }
  if (value === "moveCharacterToLocation") {
    return defaultMoveAction(document, beatId);
  }
  if (value.startsWith("startTimer:")) {
    const attachmentId = value.slice("startTimer:".length);
    return { op: "startTimer", attachmentId };
  }
  if (value.startsWith("followEdge:")) {
    const edgeId = value.slice("followEdge:".length);
    return { op: "followEdge", edgeId };
  }
  const fallback = thenOptionsForBeat(document, beatId)[0];
  if (fallback?.value.startsWith("startTimer:")) {
    return {
      op: "startTimer",
      attachmentId: fallback.value.slice("startTimer:".length),
    };
  }
  return { op: "revealContinue" };
}

function resolveThenValue(
  document: StoryGraphDocument,
  beatId: string,
  value: string,
): { document: StoryGraphDocument; action: StoryReactionDo } {
  if (value.startsWith("goToBeat:")) {
    const toBeatId = value.slice("goToBeat:".length);
    const ensured = ensureNonChoicePathToBeat(document, beatId, toBeatId);
    return {
      document: ensured.document,
      action: { op: "followEdge", edgeId: ensured.edgeId },
    };
  }
  return { document, action: decodeThenAction(value, document, beatId) };
}

function buildDoFromActions(
  primary: StoryReactionDo,
  onContinue: StoryReactionDo | null,
): StoryReaction["do"] {
  if (primary.op !== "revealContinue") {
    return [primary];
  }
  if (onContinue) {
    return [primary, onContinue];
  }
  return [primary];
}

type BeatReactionsInspectorProps = {
  document: StoryGraphDocument;
  beatId: string;
  columnLayout?: boolean;
  onReactionsChange: (beatId: string, reactions: StoryReaction[]) => void;
  onDocumentChange: (document: StoryGraphDocument) => void;
};

function ThenSelectReadout({ label }: { label: string }) {
  if (!label) {
    return null;
  }
  return (
    <p className="select-readout text-[0.6875rem] leading-snug text-muted-foreground [overflow-wrap:anywhere]">
      {label}
    </p>
  );
}

export function BeatReactionsInspector({
  document,
  beatId,
  columnLayout = false,
  onReactionsChange,
  onDocumentChange,
}: BeatReactionsInspectorProps) {
  const beat = document.beats.find((item) => item.id === beatId);
  const scene = beat ? sceneForBeat(document, beatId) : undefined;
  const reactions = beat?.reactions ?? [];
  const timers = timerAttachmentsForBeat(document, beatId);
  const thenOptions = thenOptionsForBeat(document, beatId);
  const onContinueOptions = thenOptionsForBeat(document, beatId, {
    includeRevealContinue: false,
  });
  const defaultSetId =
    scene != null ? defaultSetIdForAuthoring(document, scene.id, beatId) : undefined;
  const attachedSetIds = scene?.attachedSetIds ?? [];
  const characters = document.libraries.characters ?? [];

  const applyReactionDo = (
    index: number,
    primaryValue: string,
    onContinueValue?: string,
  ) => {
    const reaction = reactions[index];
    if (!reaction) {
      return;
    }
    const primaryResolved = resolveThenValue(document, beatId, primaryValue);
    let doc = primaryResolved.document;
    const primaryAction = primaryResolved.action;

    let onContinueAction: StoryReactionDo | null = null;
    if (primaryAction.op === "revealContinue" && onContinueValue !== undefined) {
      if (onContinueValue) {
        const onContinueResolved = resolveThenValue(doc, beatId, onContinueValue);
        doc = onContinueResolved.document;
        onContinueAction = onContinueResolved.action;
      }
    } else if (primaryAction.op === "revealContinue") {
      onContinueAction = reaction.do[1] ?? null;
    }

    const nextDo = buildDoFromActions(primaryAction, onContinueAction);
    const nextReactions = reactions.map((item, reactionIndex) =>
      reactionIndex === index ? { ...item, do: nextDo } : item,
    );

    onDocumentChange(setBeatReactions(doc, beatId, nextReactions));
  };

  const updateEnterLeaveField = (
    index: number,
    field: "characterId" | "setId",
    value: string,
  ) => {
    const reaction = reactions[index];
    const primary = reaction?.do[0];
    if (primary?.op !== "enterSet" && primary?.op !== "leaveSet") {
      return;
    }
    const nextDo = [{ ...primary, [field]: value }] as StoryReaction["do"];
    updateReaction(index, { do: nextDo });
  };

  const updateMoveField = (
    index: number,
    field: "characterId" | "setId" | "locationId",
    value: string,
  ) => {
    const reaction = reactions[index];
    const primary = reaction?.do[0];
    if (primary?.op !== "moveCharacterToLocation") {
      return;
    }
    let next = { ...primary, [field]: value };
    if (field === "setId") {
      const locations = locationsOnSet(document, value);
      const stillValid = locations.some((item) => item.id === next.locationId);
      if (!stillValid) {
        next = { ...next, locationId: locations[0]?.id ?? "" };
      }
    }
    updateReaction(index, { do: [next] });
  };

  const updateWhenCharacterSetFilter = (
    index: number,
    field: "characterId" | "setId",
    value: string,
  ) => {
    const reaction = reactions[index];
    if (!reaction) {
      return;
    }
    const nextWhen = { ...(reaction.when ?? {}) };
    if (value === "") {
      delete nextWhen[field];
    } else {
      nextWhen[field] = value;
    }
    const hasWhen = Object.keys(nextWhen).length > 0;
    updateReaction(index, { when: hasWhen ? nextWhen : undefined });
  };

  const updateWhenLocationFilter = (
    index: number,
    field: "characterId" | "locationId",
    value: string,
  ) => {
    const reaction = reactions[index];
    if (!reaction) {
      return;
    }
    const nextWhen = { ...(reaction.when ?? {}) };
    if (value === "") {
      delete nextWhen[field];
    } else {
      nextWhen[field] = value;
    }
    const hasWhen = Object.keys(nextWhen).length > 0;
    updateReaction(index, { when: hasWhen ? nextWhen : undefined });
  };

  const updateReaction = (index: number, patch: Partial<StoryReaction>) => {
    const next = reactions.map((reaction, reactionIndex) =>
      reactionIndex === index ? { ...reaction, ...patch } : reaction,
    );
    onReactionsChange(beatId, next);
  };

  const addReaction = () => {
    const defaultDo =
      timers.length > 0
        ? ([{ op: "startTimer", attachmentId: timers[0]!.id }] as StoryReaction["do"])
        : ([{ op: "revealContinue" }] as StoryReaction["do"]);
    onReactionsChange(beatId, [
      ...reactions,
      {
        on: "beat.entered",
        do: defaultDo,
      },
    ]);
  };

  const removeReaction = (index: number) => {
    onReactionsChange(
      beatId,
      reactions.filter((_, reactionIndex) => reactionIndex !== index),
    );
  };

  return (
    <div className="space-y-3">
      <div>
        {columnLayout ? null : (
          <p className="text-sm font-medium">Reactions</p>
        )}
        <p className="text-xs text-muted-foreground">
          Each card is <strong>When</strong> → <strong>Then</strong> only.
        </p>
        {defaultSetId ? (
          <p className="text-xs text-muted-foreground" role="status">
            Default set · <strong>{setName(document, defaultSetId)}</strong> — Set
            pickers on enter/leave/move pre-fill here; you may choose any attached set.
          </p>
        ) : defaultSetId === null ? (
          <p className="text-xs text-amber-700 dark:text-amber-400" role="status">
            Default set varies by branch — align branches with matching change-active-set
            beats, or fix the graph before play-ready.
          </p>
        ) : null}
      </div>
      {reactions.map((reaction, index) => {
        const showTimerFilter = reaction.on === "timer.completed";
        const showCharacterSetWhenFilters =
          reaction.on === "characterEnteredSet" || reaction.on === "characterLeftSet";
        const showLocationWhenFilters = reaction.on === "characterEnteredSetLocation";
        const primaryAction = reaction.do[0];
        const showEnterLeaveFields =
          primaryAction?.op === "enterSet" || primaryAction?.op === "leaveSet";
        const showMoveFields = primaryAction?.op === "moveCharacterToLocation";
        const moveSetId =
          primaryAction?.op === "moveCharacterToLocation" ? primaryAction.setId : "";
        const moveLocationOptions = moveSetId ? locationsOnSet(document, moveSetId) : [];
        const timerAttachmentId =
          reaction.when?.attachmentId ?? timers[0]?.id ?? "";
        const thenValue = encodeThen(reaction);
        const thenLabel =
          thenOptions.find((option) => option.value === thenValue)?.label ?? "";
        const showOnContinue = reaction.do[0]?.op === "revealContinue";
        const onContinueValue = encodeOnContinue(reaction);
        const onContinueLabel =
          onContinueOptions.find((option) => option.value === onContinueValue)
            ?.label ?? "";

        return (
          <div key={`reaction-${index}`} className="space-y-2 rounded-md border p-2">
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-8 px-2 text-xs"
                onClick={() => removeReaction(index)}
              >
                Remove
              </Button>
            </div>
            <div className="space-y-1">
              <Label htmlFor={`reaction-when-${index}`}>When</Label>
              <select
                id={`reaction-when-${index}`}
                aria-label="When"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={reaction.on}
                onChange={(event) => {
                  const on = event.target.value;
                  const patch: Partial<StoryReaction> = { on };
                  if (on === "timer.completed" && timers[0]) {
                    patch.when = { attachmentId: timers[0].id };
                  } else if (
                    on === "characterEnteredSet" ||
                    on === "characterLeftSet" ||
                    on === "characterEnteredSetLocation"
                  ) {
                    patch.when = undefined;
                  } else {
                    patch.when = undefined;
                  }
                  updateReaction(index, patch);
                }}
              >
                {WHEN_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              {reaction.on === "characterEnteredSet" ? (
                <p className="text-xs text-muted-foreground">
                  Fires after a successful <strong>enter set</strong> action—not at
                  scene start or a change active set cut.
                </p>
              ) : null}
              {reaction.on === "characterLeftSet" ? (
                <p className="text-xs text-muted-foreground">
                  Fires after a successful <strong>leave set</strong> action—not at
                  scene start or a change active set cut.
                </p>
              ) : null}
              {reaction.on === "characterEnteredSetLocation" ? (
                <p className="text-xs text-muted-foreground">
                  Fires after a successful <strong>move</strong> changes a location
                  slot—not at scene start or a change active set cut.
                </p>
              ) : null}
            </div>
            {showCharacterSetWhenFilters ? (
              <div className="space-y-2 rounded-sm border border-dashed p-2">
                <div className="space-y-1">
                  <Label htmlFor={`reaction-filter-char-${index}`}>Character</Label>
                  <select
                    id={`reaction-filter-char-${index}`}
                    aria-label="Character"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={reaction.when?.characterId ?? ""}
                    onChange={(event) =>
                      updateWhenCharacterSetFilter(index, "characterId", event.target.value)
                    }
                  >
                    <option value="">Any</option>
                    {characters.map((character) => (
                      <option key={character.id} value={character.id}>
                        {characterName(document, character.id)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`reaction-filter-set-${index}`}>Set</Label>
                  <select
                    id={`reaction-filter-set-${index}`}
                    aria-label="Set"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={reaction.when?.setId ?? ""}
                    onChange={(event) =>
                      updateWhenCharacterSetFilter(index, "setId", event.target.value)
                    }
                  >
                    <option value="">Any</option>
                    {attachedSetIds.map((setId) => (
                      <option key={setId} value={setId}>
                        {setName(document, setId)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : null}
            {showLocationWhenFilters ? (
              <div className="space-y-2 rounded-sm border border-dashed p-2">
                <div className="space-y-1">
                  <Label htmlFor={`reaction-filter-loc-char-${index}`}>Character</Label>
                  <select
                    id={`reaction-filter-loc-char-${index}`}
                    aria-label="Character"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={reaction.when?.characterId ?? ""}
                    onChange={(event) =>
                      updateWhenLocationFilter(index, "characterId", event.target.value)
                    }
                  >
                    <option value="">Any</option>
                    {characters.map((character) => (
                      <option key={character.id} value={character.id}>
                        {characterName(document, character.id)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`reaction-filter-loc-${index}`}>Location</Label>
                  <select
                    id={`reaction-filter-loc-${index}`}
                    aria-label="Location"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={reaction.when?.locationId ?? ""}
                    onChange={(event) =>
                      updateWhenLocationFilter(index, "locationId", event.target.value)
                    }
                  >
                    <option value="">Any</option>
                    {attachedSetIds.flatMap((setId) =>
                      locationsOnSet(document, setId).map((location) => (
                        <option
                          key={`${setId}-${location.id}`}
                          value={location.id}
                        >
                          {setName(document, setId)} · {location.name ?? location.title ?? location.id}
                        </option>
                      )),
                    )}
                  </select>
                </div>
              </div>
            ) : null}
            {showTimerFilter && timers.length > 0 ? (
              <div className="space-y-1">
                <Label htmlFor={`reaction-timer-${index}`}>Timer</Label>
                <select
                  id={`reaction-timer-${index}`}
                  aria-label="Timer"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={timerAttachmentId}
                  onChange={(event) =>
                    updateReaction(index, {
                      when: { attachmentId: event.target.value },
                    })
                  }
                >
                  {timers.map((timer) => (
                    <option key={timer.id} value={timer.id}>
                      Timer on this beat
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <div className="space-y-1">
              <Label htmlFor={`reaction-then-${index}`}>Then</Label>
              <select
                id={`reaction-then-${index}`}
                aria-label="Then"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={thenValue}
                onChange={(event) =>
                  applyReactionDo(index, event.target.value, "")
                }
              >
                {thenOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <ThenSelectReadout label={thenLabel} />
            </div>
            {showEnterLeaveFields && primaryAction ? (
              <div className="space-y-2 rounded-sm border border-dashed p-2">
                <div className="space-y-1">
                  <Label htmlFor={`reaction-enterleave-char-${index}`}>Character</Label>
                  <select
                    id={`reaction-enterleave-char-${index}`}
                    aria-label="Character"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={
                      primaryAction.op === "enterSet" || primaryAction.op === "leaveSet"
                        ? primaryAction.characterId
                        : ""
                    }
                    onChange={(event) =>
                      updateEnterLeaveField(index, "characterId", event.target.value)
                    }
                  >
                    {characters.map((character) => (
                      <option key={character.id} value={character.id}>
                        {characterName(document, character.id)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`reaction-enterleave-set-${index}`}>Set</Label>
                  <select
                    id={`reaction-enterleave-set-${index}`}
                    aria-label="Set"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={
                      primaryAction.op === "enterSet" || primaryAction.op === "leaveSet"
                        ? primaryAction.setId
                        : ""
                    }
                    onChange={(event) =>
                      updateEnterLeaveField(index, "setId", event.target.value)
                    }
                  >
                    {attachedSetIds.map((setId) => (
                      <option key={setId} value={setId}>
                        {setName(document, setId)}
                      </option>
                    ))}
                  </select>
                  {primaryAction.op === "enterSet" ? (
                    <p className="text-xs text-muted-foreground">
                      Does nothing if the character is already present on that set.
                    </p>
                  ) : null}
                  {primaryAction.op === "leaveSet" ? (
                    <p className="text-xs text-muted-foreground">
                      Clears that set&apos;s location for this character when they leave.
                    </p>
                  ) : null}
                </div>
              </div>
            ) : null}
            {showMoveFields && primaryAction?.op === "moveCharacterToLocation" ? (
              <div className="space-y-2 rounded-sm border border-dashed p-2">
                <div className="space-y-1">
                  <Label htmlFor={`reaction-move-char-${index}`}>Character</Label>
                  <select
                    id={`reaction-move-char-${index}`}
                    aria-label="Character"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={primaryAction.characterId}
                    onChange={(event) =>
                      updateMoveField(index, "characterId", event.target.value)
                    }
                  >
                    {characters.map((character) => (
                      <option key={character.id} value={character.id}>
                        {characterName(document, character.id)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`reaction-move-set-${index}`}>Set</Label>
                  <select
                    id={`reaction-move-set-${index}`}
                    aria-label="Set"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={primaryAction.setId}
                    onChange={(event) =>
                      updateMoveField(index, "setId", event.target.value)
                    }
                  >
                    {attachedSetIds.map((setId) => (
                      <option key={setId} value={setId}>
                        {setName(document, setId)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`reaction-move-location-${index}`}>Location</Label>
                  <select
                    id={`reaction-move-location-${index}`}
                    aria-label="Location"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={primaryAction.locationId}
                    onChange={(event) =>
                      updateMoveField(index, "locationId", event.target.value)
                    }
                    disabled={moveLocationOptions.length === 0}
                  >
                    {moveLocationOptions.length === 0 ? (
                      <option value="">No locations on this set</option>
                    ) : (
                      moveLocationOptions.map((location) => (
                        <option key={location.id} value={location.id}>
                          {location.name ?? location.title ?? location.id}
                        </option>
                      ))
                    )}
                  </select>
                  <p className="text-xs text-muted-foreground">
                    If the character is not present on the chosen set, play will{" "}
                    <strong>auto-enter</strong> them first, then update the location.
                  </p>
                </div>
              </div>
            ) : null}
            {showOnContinue ? (
              <div className="space-y-1">
                <Label htmlFor={`reaction-on-continue-${index}`}>On continue</Label>
                <select
                  id={`reaction-on-continue-${index}`}
                  aria-label="On continue"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={onContinueValue}
                  onChange={(event) =>
                    applyReactionDo(index, thenValue, event.target.value)
                  }
                >
                  <option value="">None</option>
                  {onContinueOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <ThenSelectReadout label={onContinueLabel} />
                <p className="text-xs text-muted-foreground">
                  Runs after the player presses <strong>Continue</strong> in the
                  Story Player.
                </p>
              </div>
            ) : null}
          </div>
        );
      })}
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="min-h-11"
        onClick={addReaction}
      >
        Add reaction
      </Button>
    </div>
  );
}