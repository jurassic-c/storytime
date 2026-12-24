import type {
  StoryCharacterRecord,
  StoryGraphDocument,
  StoryLocationRecord,
  StoryReaction,
  StorySetRecord,
  TimerAttachment,
} from "./story-document-types.js";
import {
  changeAttributeDefinitionValueType,
  createDefaultBeatEnteredListener,
  createListenerFromHearableEvent,
  ENTITY_ID_PATTERN,
  readListenerApplyEffects,
  readListenerFollowPathEdgeId,
  readListenerStateCondition,
  readLiveSetBody,
  readBeatListeners,
  readSceneRules,
  type ListenerStateCondition,
  dialogEndingMode,
  parseDialogBeatBody,
  readMoveCharacterBody,
  readTimerBeatBody,
  renameCharacterId,
  withCompleteStamp,
  type DialogBeatBody,
  renameEntityId,
  renameLocationId,
  renameSetId,
  stripListenerGraphToFollowPathOnly,
  type LiveSetListener,
  type MoveStep,
  type StoryEffect,
  type StoryDocument,
} from "@storytime/schema";

import { isConvertedStoryDocument } from "./live-set-editor.js";
import {
  ensurePlayStartDefaultsForAttachment,
  isCharacterPresentOnSetAtPlayStart,
  prunePlayStartForDetachedCharacter,
  getCharacterSetPlayStartLocationId,
  prunePlayStartForDetachedSet,
  setCharacterSetPlayStartLocation,
  setCharacterSetPlayStartPresence,
} from "./character-set-play-start.js";
import { beatDisplayName, sceneDisplayName } from "./entity-display-name.js";
import { snakeCaseFromLabel } from "./entity-attributes/snake-case.js";
import { pruneUnreferencedOutgoingNarrationEdgesFromBeat } from "./orphan-narration-paths.js";
import {
  getActSceneLayout,
  getBeatLayout,
  pruneBeatPathAnchors,
  removeBeatNodeLayout,
  removeSceneLayoutHints,
  withActSceneLayout,
  withBeatLayout,
} from "./editor-layout.js";

export {
  ensurePlayStartDefaultsForAttachment,
  getCharacterSetPlayStartLocationId,
  isCharacterPresentOnSetAtPlayStart,
  setCharacterSetPlayStartLocation,
  setCharacterSetPlayStartPresence,
} from "./character-set-play-start.js";
export {
  dismissPlacementEmphasisBanner,
  placementEmphasisStorageKey,
  readPlacementEmphasisDismissedActiveSetId,
  shouldShowPlacementEmphasisBanner,
} from "./placement-emphasis-banner.js";

export type { StoryGraphDocument };

export function getStoryEntrySceneId(document: StoryGraphDocument): string {
  const edge = document.edges.actScene[0];
  if (edge) {
    return edge.toSceneId;
  }
  return document.entry.sceneId;
}

export function beatsForScene(
  document: StoryGraphDocument,
  sceneId: string,
): StoryGraphDocument["beats"] {
  return document.beats.filter((beat) => beat.sceneId === sceneId);
}

export function listScenesForAct(
  document: StoryGraphDocument,
  actId: string,
): StoryGraphDocument["scenes"] {
  const entrySceneId = getStoryEntrySceneId(document);
  const inActOrder = document.scenes.filter((scene) => {
    if (scene.id === entrySceneId) {
      return true;
    }
    const linked = document.edges.actScene.some(
      (edge) => edge.fromActId === actId && edge.toSceneId === scene.id,
    );
    return linked || document.acts.length === 1;
  });
  if (document.acts.length !== 1 || actId !== document.acts[0]?.id) {
    return inActOrder;
  }
  const entry = inActOrder.find((scene) => scene.id === entrySceneId);
  const rest = inActOrder.filter((scene) => scene.id !== entrySceneId);
  return entry ? [entry, ...rest] : inActOrder;
}

export function nextSceneTitle(document: StoryGraphDocument): string {
  const count = document.scenes.length + 1;
  return `Scene ${count}`;
}

export function defaultBeatTitleForScene(sceneTitle: string): string {
  return sceneTitle.trim().length > 0 ? `Entry beat — ${sceneTitle}` : "Entry beat";
}

export function generateClientId(): string {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === "function") {
    try {
      return cryptoApi.randomUUID();
    } catch {
      // Non-secure origins (e.g. http://nginx in Compose E2E) cannot use randomUUID.
    }
  }
  return `id_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function collectStructuralEntityIds(document: StoryGraphDocument): Set<string> {
  const taken = new Set<string>();
  for (const act of document.acts) {
    taken.add(act.id);
  }
  for (const scene of document.scenes) {
    taken.add(scene.id);
  }
  for (const beat of document.beats) {
    taken.add(beat.id);
  }
  for (const edge of document.edges.actScene) {
    taken.add(edge.id);
  }
  for (const edge of document.edges.sceneBeat) {
    taken.add(edge.id);
  }
  for (const edge of document.edges.beat) {
    taken.add(edge.id);
  }
  return taken;
}

function uniqueStructuralEntityId(base: string, taken: Set<string>): string {
  let slug = base.replace(/-/g, "_").replace(/_+/g, "_").replace(/^_+|_+$/g, "");
  if (!slug.length || !ENTITY_ID_PATTERN.test(slug)) {
    slug = `scene_${taken.size + 1}`;
  }
  let candidate = slug;
  let suffix = 2;
  while (taken.has(candidate)) {
    candidate = `${slug}_${suffix}`;
    suffix += 1;
  }
  return candidate;
}

export function defaultSceneStructuralId(
  document: StoryGraphDocument,
  sceneTitle: string,
): string {
  const taken = collectStructuralEntityIds(document);
  const fromLabel = snakeCaseFromLabel(sceneTitle);
  const fallback = `scene_${document.scenes.length + 1}`;
  const base = fromLabel.length > 0 ? fromLabel : fallback;
  return uniqueStructuralEntityId(base, taken);
}

export function defaultEntryBeatStructuralId(
  document: StoryGraphDocument,
  sceneId: string,
): string {
  const taken = collectStructuralEntityIds(document);
  taken.add(sceneId);
  return uniqueStructuralEntityId(`${sceneId}_entry`, taken);
}

export type AddSceneOptions = {
  sceneId?: string;
  beatId?: string;
  title?: string;
  createId?: () => string;
};

export function addScene(
  document: StoryGraphDocument,
  options: AddSceneOptions = {},
): StoryGraphDocument {
  const act = document.acts[0];
  if (!act) {
    return document;
  }
  const title = options.title ?? nextSceneTitle(document);
  const sceneId =
    options.sceneId ??
    (options.createId
      ? options.createId()
      : defaultSceneStructuralId(document, title));
  const beatId =
    options.beatId ??
    (options.createId
      ? options.createId()
      : defaultEntryBeatStructuralId(document, sceneId));

  const scene: StoryGraphDocument["scenes"][number] = {
    id: sceneId,
    name: title,
    title,
    entryBeatId: beatId,
    attachedSetIds: [],
    identity: { idOverride: false },
  };
  const beat: StoryGraphDocument["beats"][number] = {
    id: beatId,
    sceneId,
    kind: "narration",
    title: defaultBeatTitleForScene(title),
    body: { text: "" },
  };

  const layout = getActSceneLayout(document);
  const sceneCount = document.scenes.length;
  const defaultY = 80 + sceneCount * 120;
  const nextLayout = {
    ...layout,
    [sceneId]: layout[sceneId] ?? { x: 280, y: defaultY },
  };

  return withActSceneLayout(
    {
      ...document,
      scenes: [...document.scenes, scene],
      beats: [...document.beats, beat],
    },
    nextLayout,
  );
}

export function renameScene(
  document: StoryGraphDocument,
  sceneId: string,
  title: string,
): StoryGraphDocument {
  return setSceneName(document, sceneId, title);
}

export function setSceneName(
  document: StoryGraphDocument,
  sceneId: string,
  name: string,
): StoryGraphDocument {
  return {
    ...document,
    scenes: document.scenes.map((scene) =>
      scene.id === sceneId ? { ...scene, name, title: name } : scene,
    ),
  };
}

export function setSceneMachineId(
  document: StoryGraphDocument,
  sceneId: string,
  id: string,
  idOverride: boolean,
): StoryGraphDocument {
  const scene = document.scenes.find((item) => item.id === sceneId);
  if (!scene) {
    return document;
  }

  if (sceneId === id) {
    return {
      ...document,
      scenes: document.scenes.map((item) =>
        item.id === sceneId ? { ...item, identity: { idOverride } } : item,
      ),
    };
  }

  if (document.scenes.some((item) => item.id === id)) {
    return {
      ...document,
      scenes: document.scenes.map((item) =>
        item.id === sceneId ? { ...item, identity: { idOverride } } : item,
      ),
    };
  }

  const renamed = renameEntityId(
    document as unknown as StoryDocument,
    "scene",
    sceneId,
    id,
  ) as StoryGraphDocument;

  return {
    ...renamed,
    scenes: renamed.scenes.map((item) =>
      item.id === id ? { ...item, identity: { idOverride } } : item,
    ),
  };
}

export function resetSceneIdFromName(
  document: StoryGraphDocument,
  sceneId: string,
): StoryGraphDocument {
  const scene = document.scenes.find((item) => item.id === sceneId);
  if (!scene) {
    return document;
  }
  const label = scene.name?.trim() || scene.title?.trim() || "";
  const slug = snakeCaseFromLabel(label);
  if (!slug.length) {
    return {
      ...document,
      scenes: document.scenes.map((item) =>
        item.id === sceneId
          ? { ...item, identity: { idOverride: false } }
          : item,
      ),
    };
  }
  return setSceneMachineId(document, sceneId, slug, false);
}

export function setSceneEntryBeat(
  document: StoryGraphDocument,
  sceneId: string,
  beatId: string,
): StoryGraphDocument {
  const beats = beatsForScene(document, sceneId);
  if (!beats.some((beat) => beat.id === beatId)) {
    return document;
  }
  return {
    ...document,
    scenes: document.scenes.map((scene) =>
      scene.id === sceneId ? { ...scene, entryBeatId: beatId } : scene,
    ),
  };
}

export function actSceneFlowEdges(
  document: StoryGraphDocument,
): Array<{ id: string; fromActId: string; toSceneId: string }> {
  const act = document.acts[0];
  if (!act) {
    return [];
  }
  const entrySceneId = getStoryEntrySceneId(document);
  const existing = document.edges.actScene.find(
    (edge) => edge.fromActId === act.id && edge.toSceneId === entrySceneId,
  );
  if (existing) {
    return [existing];
  }
  return [
    {
      id: `${document.id}_edge_act_scene`,
      fromActId: act.id,
      toSceneId: entrySceneId,
    },
  ];
}

export function ensureSingleActSceneEdge(document: StoryGraphDocument): StoryGraphDocument {
  const edges = actSceneFlowEdges(document);
  return {
    ...document,
    edges: {
      ...document.edges,
      actScene: edges,
    },
  };
}

export function beatById(
  document: StoryGraphDocument,
  beatId: string,
): StoryGraphDocument["beats"][number] | undefined {
  return document.beats.find((beat) => beat.id === beatId);
}

export function inSceneBeatPaths(
  document: StoryGraphDocument,
  sceneId: string,
): StoryGraphDocument["edges"]["beat"] {
  const beatIds = new Set(beatsForScene(document, sceneId).map((beat) => beat.id));
  return document.edges.beat.filter((path) => {
    if (!beatIds.has(path.fromBeatId)) {
      return false;
    }
    return path.toBeatId != null && beatIds.has(path.toBeatId);
  });
}

export function outgoingBeatPaths(
  document: StoryGraphDocument,
  fromBeatId: string,
): StoryGraphDocument["edges"]["beat"] {
  return document.edges.beat.filter((path) => path.fromBeatId === fromBeatId);
}

export type AddBeatOptions = {
  beatId?: string;
  title?: string;
  createId?: () => string;
  position?: { x: number; y: number };
};

export type AddableBeatKind =
  | "narration"
  | "choice"
  | "changeActiveSet"
  | "moveCharacter"
  | "timer"
  | "liveSet"
  | "dialog";

export function addBeat(
  document: StoryGraphDocument,
  sceneId: string,
  kind: AddableBeatKind,
  options: AddBeatOptions = {},
): StoryGraphDocument {
  const scene = document.scenes.find((item) => item.id === sceneId);
  if (!scene) {
    return document;
  }
  const createId = options.createId ?? generateClientId;
  const beatId = options.beatId ?? createId();
  const sceneBeats = beatsForScene(document, sceneId);
  const title =
    options.title ??
    (kind === "choice"
      ? "Choice beat"
      : kind === "changeActiveSet"
        ? "Change active set beat"
        : kind === "moveCharacter"
          ? "Move character(s) beat"
          : kind === "timer"
            ? "Timer beat"
            : kind === "liveSet"
              ? "Live Set beat"
              : kind === "dialog"
                ? `Dialog beat ${sceneBeats.length + 1}`
                : `Narration beat ${sceneBeats.length + 1}`);

  const defaultCutSetId =
    scene.activeSetId != null &&
    (scene.attachedSetIds ?? []).includes(scene.activeSetId)
      ? scene.activeSetId
      : (scene.attachedSetIds ?? [])[0] ?? "";

  const beat: StoryGraphDocument["beats"][number] = {
    id: beatId,
    sceneId,
    kind,
    name: title,
    title,
    body:
      kind === "narration"
        ? { text: "" }
        : kind === "changeActiveSet"
          ? { setId: defaultCutSetId }
          : kind === "moveCharacter"
            ? { steps: [] }
            : kind === "timer"
              ? { durationMs: 0 }
              : kind === "liveSet"
                ? { listeners: [] }
                : kind === "dialog"
                  ? { nodes: [] }
                  : {},
    identity: { idOverride: false },
  };

  const layout = getBeatLayout(document, sceneId);
  const index = sceneBeats.length;
  const defaultPosition = { x: 120 + index * 200, y: 160 + (index % 2) * 80 };
  const nextLayout = {
    ...layout,
    [beatId]: layout[beatId] ?? options.position ?? defaultPosition,
  };

  const next = withBeatLayout(
    {
      ...document,
      beats: [...document.beats, beat],
    },
    sceneId,
    nextLayout,
  );
  if (kind === "dialog" && isConvertedStoryDocument(document)) {
    return withCompleteStamp(next);
  }
  return next;
}

function mapMoveCharacterSteps(
  document: StoryGraphDocument,
  beatId: string,
  mapSteps: (steps: MoveStep[]) => MoveStep[],
): StoryGraphDocument {
  return {
    ...document,
    beats: document.beats.map((beat) => {
      if (beat.id !== beatId || beat.kind !== "moveCharacter") {
        return beat;
      }
      const { steps } = readMoveCharacterBody(beat);
      return {
        ...beat,
        body: { steps: mapSteps(steps) },
      };
    }),
  };
}

export function addMoveCharacterStep(
  document: StoryGraphDocument,
  beatId: string,
  step: MoveStep,
): StoryGraphDocument {
  return mapMoveCharacterSteps(document, beatId, (steps) => [...steps, step]);
}

export function removeMoveCharacterStep(
  document: StoryGraphDocument,
  beatId: string,
  stepIndex: number,
): StoryGraphDocument {
  return mapMoveCharacterSteps(document, beatId, (steps) =>
    steps.filter((_, index) => index !== stepIndex),
  );
}

export function moveMoveCharacterStep(
  document: StoryGraphDocument,
  beatId: string,
  fromIndex: number,
  direction: "up" | "down",
): StoryGraphDocument {
  return mapMoveCharacterSteps(document, beatId, (steps) => {
    const toIndex = direction === "up" ? fromIndex - 1 : fromIndex + 1;
    if (toIndex < 0 || toIndex >= steps.length) {
      return steps;
    }
    const next = [...steps];
    const [item] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, item!);
    return next;
  });
}

export function updateMoveCharacterStep(
  document: StoryGraphDocument,
  beatId: string,
  stepIndex: number,
  step: MoveStep,
): StoryGraphDocument {
  return mapMoveCharacterSteps(document, beatId, (steps) =>
    steps.map((existing, index) => (index === stepIndex ? step : existing)),
  );
}

export function setBeatTitle(
  document: StoryGraphDocument,
  beatId: string,
  title: string,
): StoryGraphDocument {
  return setBeatName(document, beatId, title);
}

export function setBeatName(
  document: StoryGraphDocument,
  beatId: string,
  name: string,
): StoryGraphDocument {
  return {
    ...document,
    beats: document.beats.map((beat) =>
      beat.id === beatId ? { ...beat, name, title: name } : beat,
    ),
  };
}

export function setChangeActiveSetBeat(
  document: StoryGraphDocument,
  beatId: string,
  setId: string,
): StoryGraphDocument {
  return {
    ...document,
    beats: document.beats.map((beat) => {
      if (beat.id !== beatId || beat.kind !== "changeActiveSet") {
        return beat;
      }
      const body =
        beat.body && typeof beat.body === "object" && beat.body !== null
          ? (beat.body as Record<string, unknown>)
          : {};
      const previousSetId =
        typeof body.setId === "string" ? (body.setId as string) : undefined;
      const nextBody: Record<string, unknown> = { ...body, setId };
      if (previousSetId !== setId && "characterLocationOverrides" in nextBody) {
        delete nextBody.characterLocationOverrides;
      }
      return {
        ...beat,
        body: nextBody,
      };
    }),
  };
}

export function setChangeActiveSetLocationOverride(
  document: StoryGraphDocument,
  beatId: string,
  characterId: string,
  override: string | null | undefined,
): StoryGraphDocument {
  return {
    ...document,
    beats: document.beats.map((beat) => {
      if (beat.id !== beatId || beat.kind !== "changeActiveSet") {
        return beat;
      }
      const body =
        beat.body && typeof beat.body === "object" && beat.body !== null
          ? ({ ...(beat.body as Record<string, unknown>) } as Record<string, unknown>)
          : {};
      const setId = typeof body.setId === "string" ? body.setId : "";
      if (!setId) {
        return beat;
      }
      const existing =
        body.characterLocationOverrides &&
        typeof body.characterLocationOverrides === "object" &&
        body.characterLocationOverrides !== null
          ? ({
              ...(body.characterLocationOverrides as Record<string, string | null>),
            } as Record<string, string | null>)
          : {};

      if (override === undefined) {
        delete existing[characterId];
      } else {
        existing[characterId] = override;
      }

      const nextBody: Record<string, unknown> = { ...body };
      if (Object.keys(existing).length === 0) {
        delete nextBody.characterLocationOverrides;
      } else {
        nextBody.characterLocationOverrides = existing;
      }
      return { ...beat, body: nextBody };
    }),
  };
}

export function setBeatMachineId(
  document: StoryGraphDocument,
  beatId: string,
  id: string,
  idOverride: boolean,
): StoryGraphDocument {
  const beat = document.beats.find((item) => item.id === beatId);
  if (!beat) {
    return document;
  }

  if (beatId === id) {
    return {
      ...document,
      beats: document.beats.map((item) =>
        item.id === beatId ? { ...item, identity: { idOverride } } : item,
      ),
    };
  }

  if (document.beats.some((item) => item.id === id)) {
    return {
      ...document,
      beats: document.beats.map((item) =>
        item.id === beatId ? { ...item, identity: { idOverride } } : item,
      ),
    };
  }

  const renamed = renameEntityId(
    document as unknown as StoryDocument,
    "beat",
    beatId,
    id,
  ) as StoryGraphDocument;

  return {
    ...renamed,
    beats: renamed.beats.map((item) =>
      item.id === id ? { ...item, identity: { idOverride } } : item,
    ),
  };
}

export function resetBeatIdFromName(
  document: StoryGraphDocument,
  beatId: string,
): StoryGraphDocument {
  const beat = document.beats.find((item) => item.id === beatId);
  if (!beat) {
    return document;
  }
  const label = beat.name?.trim() || beat.title?.trim() || "";
  const slug = snakeCaseFromLabel(label);
  if (!slug.length) {
    return {
      ...document,
      beats: document.beats.map((item) =>
        item.id === beatId
          ? { ...item, identity: { idOverride: false } }
          : item,
      ),
    };
  }
  return setBeatMachineId(document, beatId, slug, false);
}

type NarrationBeatBody = {
  text: string;
  attachments?: TimerAttachment[];
  showContinue?: boolean;
} & Record<string, unknown>;

function narrationBody(beat: StoryGraphDocument["beats"][number]): NarrationBeatBody {
  if (beat.body && typeof beat.body === "object" && beat.body !== null) {
    const body = beat.body as {
      text?: unknown;
      attachments?: TimerAttachment[];
      showContinue?: boolean;
    } & Record<string, unknown>;
    return {
      ...body,
      text: typeof body.text === "string" ? body.text : "",
      attachments: body.attachments,
    };
  }
  return { text: "" };
}

export function timerAttachmentsForBeat(
  document: StoryGraphDocument,
  beatId: string,
): TimerAttachment[] {
  const beat = beatById(document, beatId);
  if (!beat || beat.kind !== "narration") {
    return [];
  }
  return narrationBody(beat).attachments ?? [];
}

export function addTimerAttachment(
  document: StoryGraphDocument,
  beatId: string,
  options: { attachmentId?: string; createId?: () => string } = {},
): StoryGraphDocument {
  const beat = beatById(document, beatId);
  if (!beat || beat.kind !== "narration") {
    return document;
  }
  const createId = options.createId ?? generateClientId;
  const attachmentId = options.attachmentId ?? createId();
  const body = narrationBody(beat);
  if (body.attachments?.some((item) => item.kind === "timer")) {
    return document;
  }
  const attachment: TimerAttachment = {
    id: attachmentId,
    kind: "timer",
    durationMs: 3000,
    anchor: "body",
    emits: "timer.completed",
  };
  return {
    ...document,
    beats: document.beats.map((item) => {
      if (item.id !== beatId) {
        return item;
      }
      return {
        ...item,
        body: {
          ...body,
          attachments: [...(body.attachments ?? []), attachment],
        },
      };
    }),
  };
}

export function readTimerBeatDurationSeconds(
  document: StoryGraphDocument,
  beatId: string,
): number | null {
  const beat = beatById(document, beatId);
  if (!beat || beat.kind !== "timer") {
    return null;
  }
  const body = readTimerBeatBody(beat);
  if (!body) {
    return null;
  }
  return body.durationMs / 1000;
}

export function setTimerBeatDurationSeconds(
  document: StoryGraphDocument,
  beatId: string,
  seconds: number,
): StoryGraphDocument {
  return {
    ...document,
    beats: document.beats.map((beat) => {
      if (beat.id !== beatId || beat.kind !== "timer") {
        return beat;
      }
      if (!Number.isFinite(seconds)) {
        return { ...beat, body: {} };
      }
      const durationMs = Math.max(0, Math.round(seconds * 1000));
      return { ...beat, body: { durationMs } };
    }),
  };
}

export function setTimerDurationSeconds(
  document: StoryGraphDocument,
  beatId: string,
  attachmentId: string,
  seconds: number,
): StoryGraphDocument {
  const safeSeconds = Number.isFinite(seconds) ? seconds : 0;
  const durationMs = Math.max(500, Math.round(safeSeconds * 1000));
  return {
    ...document,
    beats: document.beats.map((beat) => {
      if (beat.id !== beatId || beat.kind !== "narration") {
        return beat;
      }
      const body = narrationBody(beat);
      const attachments = (body.attachments ?? []).map((item) =>
        item.id === attachmentId ? { ...item, durationMs } : item,
      );
      return {
        ...beat,
        body: { ...body, attachments },
      };
    }),
  };
}

export function removeTimerAttachment(
  document: StoryGraphDocument,
  beatId: string,
  attachmentId: string,
): StoryGraphDocument {
  return {
    ...document,
    beats: document.beats.map((beat) => {
      if (beat.id !== beatId || beat.kind !== "narration") {
        return beat;
      }
      const body = narrationBody(beat);
      return {
        ...beat,
        body: {
          ...body,
          attachments: (body.attachments ?? []).filter((item) => item.id !== attachmentId),
        },
      };
    }),
  };
}

export function setBeatReactions(
  document: StoryGraphDocument,
  beatId: string,
  reactions: StoryReaction[],
): StoryGraphDocument {
  const withReactions: StoryGraphDocument = {
    ...document,
    beats: document.beats.map((beat) =>
      beat.id === beatId ? { ...beat, reactions } : beat,
    ),
  };
  return pruneBeatPathAnchors(
    pruneUnreferencedOutgoingNarrationEdgesFromBeat(withReactions, beatId),
  );
}

export function setBeatOnEnterEffects(
  document: StoryGraphDocument,
  beatId: string,
  effects: StoryEffect[],
): StoryGraphDocument {
  return {
    ...document,
    beats: document.beats.map((beat) => {
      if (beat.id !== beatId) {
        return beat;
      }
      if (effects.length === 0) {
        const { onEnter: _removed, ...rest } = beat;
        return rest;
      }
      return { ...beat, onEnter: effects };
    }),
  };
}

export function setNarrationText(
  document: StoryGraphDocument,
  beatId: string,
  text: string,
): StoryGraphDocument {
  return {
    ...document,
    beats: document.beats.map((beat) => {
      if (beat.id !== beatId || beat.kind !== "narration") {
        return beat;
      }
      const body = narrationBody(beat);
      return {
        ...beat,
        body: { ...body, text },
      };
    }),
  };
}

export function setNarrationShowContinue(
  document: StoryGraphDocument,
  beatId: string,
  showContinue: boolean,
): StoryGraphDocument {
  return {
    ...document,
    beats: document.beats.map((beat) => {
      if (beat.id !== beatId || beat.kind !== "narration") {
        return beat;
      }
      const body = narrationBody(beat);
      const nextBody = { ...body };
      if (showContinue) {
        nextBody.showContinue = true;
      } else {
        delete nextBody.showContinue;
      }
      return {
        ...beat,
        body: nextBody,
      };
    }),
  };
}

function choiceBody(
  beat: StoryGraphDocument["beats"][number],
): { text?: string } & Record<string, unknown> {
  if (beat.body && typeof beat.body === "object" && beat.body !== null) {
    return beat.body as { text?: string } & Record<string, unknown>;
  }
  return {};
}

export function setChoicePromptText(
  document: StoryGraphDocument,
  beatId: string,
  text: string,
): StoryGraphDocument {
  return {
    ...document,
    beats: document.beats.map((beat) => {
      if (beat.id !== beatId || beat.kind !== "choice") {
        return beat;
      }
      const body = choiceBody(beat);
      return {
        ...beat,
        body: { ...body, text },
      };
    }),
  };
}

function readDialogBody(beat: StoryGraphDocument["beats"][number]): DialogBeatBody {
  return parseDialogBeatBody(beat) ?? { nodes: [] };
}

function mapDialogBody(
  document: StoryGraphDocument,
  beatId: string,
  map: (body: DialogBeatBody) => DialogBeatBody,
): StoryGraphDocument {
  return {
    ...document,
    beats: document.beats.map((beat) => {
      if (beat.id !== beatId || beat.kind !== "dialog") {
        return beat;
      }
      return { ...beat, body: map(readDialogBody(beat)) };
    }),
  };
}

export function addDialogLineNode(
  document: StoryGraphDocument,
  beatId: string,
  options: { createId?: () => string } = {},
): StoryGraphDocument {
  const createId = options.createId ?? generateClientId;
  const nodeId = createId();
  return mapDialogBody(document, beatId, (body) => {
    const last = body.nodes[body.nodes.length - 1];
    const insertAt =
      last?.kind === "playerChoice" ? Math.max(body.nodes.length - 1, 0) : body.nodes.length;
    const nodes = [...body.nodes];
    nodes.splice(insertAt, 0, { kind: "line", id: nodeId, text: "" });
    return { nodes };
  });
}

export function updateDialogLineText(
  document: StoryGraphDocument,
  beatId: string,
  nodeId: string,
  text: string,
): StoryGraphDocument {
  return mapDialogBody(document, beatId, (body) => ({
    nodes: body.nodes.map((node) =>
      node.kind === "line" && node.id === nodeId ? { ...node, text } : node,
    ),
  }));
}

export function reorderDialogNodes(
  document: StoryGraphDocument,
  beatId: string,
  fromLineIndex: number,
  toLineIndex: number,
): StoryGraphDocument {
  return mapDialogBody(document, beatId, (body) => {
    const lineNodes = body.nodes.filter((node) => node.kind === "line");
    const tail = body.nodes.filter((node) => node.kind !== "line");
    if (
      fromLineIndex < 0 ||
      fromLineIndex >= lineNodes.length ||
      toLineIndex < 0 ||
      toLineIndex >= lineNodes.length ||
      fromLineIndex === toLineIndex
    ) {
      return body;
    }
    const nextLines = [...lineNodes];
    const [item] = nextLines.splice(fromLineIndex, 1);
    nextLines.splice(toLineIndex, 0, item!);
    return { nodes: [...nextLines, ...tail] };
  });
}

export function moveDialogLineNode(
  document: StoryGraphDocument,
  beatId: string,
  lineNodeId: string,
  direction: "up" | "down",
): StoryGraphDocument {
  const beat = beatById(document, beatId);
  if (!beat || beat.kind !== "dialog") {
    return document;
  }
  const body = readDialogBody(beat);
  const lineNodes = body.nodes.filter((node) => node.kind === "line");
  const fromLineIndex = lineNodes.findIndex((node) => node.id === lineNodeId);
  if (fromLineIndex < 0) {
    return document;
  }
  const toLineIndex = direction === "up" ? fromLineIndex - 1 : fromLineIndex + 1;
  return reorderDialogNodes(document, beatId, fromLineIndex, toLineIndex);
}

export function removeDialogLineNode(
  document: StoryGraphDocument,
  beatId: string,
  lineNodeId: string,
): StoryGraphDocument {
  return mapDialogBody(document, beatId, (body) => ({
    nodes: body.nodes.filter(
      (node) => !(node.kind === "line" && node.id === lineNodeId),
    ),
  }));
}

export function defaultBeatPathKindForConnect(
  document: StoryGraphDocument,
  fromBeatId: string,
): "choice" | "default" {
  const fromBeat = beatById(document, fromBeatId);
  if (!fromBeat) {
    return "default";
  }
  if (fromBeat.kind === "choice") {
    return "choice";
  }
  if (fromBeat.kind === "dialog") {
    const body = parseDialogBeatBody(fromBeat);
    if (body && dialogEndingMode(body) === "playerChoice") {
      return "choice";
    }
  }
  return "default";
}

export function findNonChoicePathToBeat(
  document: StoryGraphDocument,
  fromBeatId: string,
  toBeatId: string,
): string | null {
  const path = document.edges.beat.find(
    (item) =>
      item.fromBeatId === fromBeatId &&
      item.toBeatId === toBeatId &&
      item.kind !== "choice",
  );
  return path?.id ?? null;
}

export function ensureNonChoicePathToBeat(
  document: StoryGraphDocument,
  fromBeatId: string,
  toBeatId: string,
  options: { createId?: () => string } = {},
): { document: StoryGraphDocument; edgeId: string } {
  const existing = findNonChoicePathToBeat(document, fromBeatId, toBeatId);
  if (existing) {
    return { document, edgeId: existing };
  }
  const createId = options.createId ?? generateClientId;
  const edgeId = createId();
  const next = addInScenePath(document, fromBeatId, toBeatId, {
    edgeId,
    kind: "default",
    createId: () => edgeId,
  });
  return { document: next, edgeId };
}

export type AddInScenePathOptions = {
  edgeId?: string;
  label?: string;
  kind?: string;
  createId?: () => string;
};

function sameSceneBeats(
  document: StoryGraphDocument,
  fromBeatId: string,
  toBeatId: string,
): boolean {
  const from = beatById(document, fromBeatId);
  const to = beatById(document, toBeatId);
  return Boolean(from && to && from.sceneId === to.sceneId);
}

export function addInScenePath(
  document: StoryGraphDocument,
  fromBeatId: string,
  toBeatId?: string,
  options: AddInScenePathOptions = {},
): StoryGraphDocument {
  if (toBeatId && !sameSceneBeats(document, fromBeatId, toBeatId)) {
    return document;
  }
  if (!beatById(document, fromBeatId)) {
    return document;
  }
  const createId = options.createId ?? generateClientId;
  const defaultKind = defaultBeatPathKindForConnect(document, fromBeatId);
  const path: StoryGraphDocument["edges"]["beat"][number] = {
    id: options.edgeId ?? createId(),
    fromBeatId,
    toBeatId,
    kind: options.kind ?? defaultKind,
    label: options.label,
  };
  return {
    ...document,
    edges: {
      ...document.edges,
      beat: [...document.edges.beat, path],
    },
  };
}

export function updateBeatPathLabel(
  document: StoryGraphDocument,
  pathId: string,
  label: string,
): StoryGraphDocument {
  return {
    ...document,
    edges: {
      ...document.edges,
      beat: document.edges.beat.map((path) =>
        path.id === pathId ? { ...path, label } : path,
      ),
    },
  };
}

export function updateBeatPathConnection(
  document: StoryGraphDocument,
  pathId: string,
  patch: {
    gates?: StoryGraphDocument["edges"]["beat"][number]["gates"];
    effects?: StoryGraphDocument["edges"]["beat"][number]["effects"];
    isElse?: true | undefined;
  },
): StoryGraphDocument {
  const path = document.edges.beat.find((item) => item.id === pathId);
  if (!path) {
    return document;
  }
  const nextIsElse = patch.isElse === true;
  const edges = document.edges.beat.map((item) => {
    if (item.id !== pathId) {
      if (nextIsElse && item.fromBeatId === path.fromBeatId && item.isElse === true) {
        const { isElse: _removed, ...rest } = item;
        return rest;
      }
      return item;
    }
    if (nextIsElse) {
      const { gates: _gates, ...withoutGates } = item;
      return {
        ...withoutGates,
        ...patch,
        isElse: true as const,
        gates: undefined,
      };
    }
    const { isElse: _removed, ...withoutElse } = item;
    return {
      ...withoutElse,
      gates: patch.gates,
      effects: patch.effects,
      isElse: undefined,
    };
  });
  return {
    ...document,
    edges: {
      ...document.edges,
      beat: edges,
    },
  };
}

export function isSceneEntryBeat(
  document: StoryGraphDocument,
  beatId: string,
): boolean {
  const beat = beatById(document, beatId);
  if (!beat) {
    return false;
  }
  const scene = document.scenes.find((item) => item.id === beat.sceneId);
  return scene?.entryBeatId === beatId;
}

export type GoesToEntryTarget = {
  beatId: string;
  sceneId: string;
  label: string;
};

export function goesToEntryTargets(
  document: StoryGraphDocument,
  fromBeatId: string,
): GoesToEntryTarget[] {
  const fromBeat = beatById(document, fromBeatId);
  if (!fromBeat) {
    return [];
  }
  return document.scenes
    .filter((scene) => scene.id !== fromBeat.sceneId)
    .map((scene) => {
      const sceneLabel = sceneDisplayName(scene);
      const entryBeat = beatById(document, scene.entryBeatId);
      const beatTitle = entryBeat
        ? beatDisplayName(entryBeat)
        : defaultBeatTitleForScene(sceneLabel);
      return {
        beatId: scene.entryBeatId,
        sceneId: scene.id,
        label: `${beatTitle} — ${sceneLabel} entry`,
      };
    });
}

function canSetPathTarget(
  document: StoryGraphDocument,
  path: StoryGraphDocument["edges"]["beat"][number],
  toBeatId: string,
): boolean {
  const fromBeat = beatById(document, path.fromBeatId);
  const toBeat = beatById(document, toBeatId);
  if (!fromBeat || !toBeat) {
    return false;
  }
  if (fromBeat.sceneId === toBeat.sceneId) {
    return true;
  }
  return fromBeat.kind === "choice" && isSceneEntryBeat(document, toBeatId);
}

export function updateBeatPathTarget(
  document: StoryGraphDocument,
  pathId: string,
  toBeatId: string,
): StoryGraphDocument {
  const path = document.edges.beat.find((item) => item.id === pathId);
  if (!path || !canSetPathTarget(document, path, toBeatId)) {
    return document;
  }
  return {
    ...document,
    edges: {
      ...document.edges,
      beat: document.edges.beat.map((item) =>
        item.id === pathId ? { ...item, toBeatId } : item,
      ),
    },
  };
}

function stripLiveSetFollowEdges(
  beats: StoryGraphDocument["beats"],
  removedPathIds: Set<string>,
): StoryGraphDocument["beats"] {
  return beats.map((beat) => {
    if (beat.kind !== "liveSet" || beat.body == null || typeof beat.body !== "object") {
      return beat;
    }
    const body = beat.body as {
      listeners?: Array<{ follow?: { edgeId?: string }; [key: string]: unknown }>;
      [key: string]: unknown;
    };
    if (!Array.isArray(body.listeners) || body.listeners.length === 0) {
      return beat;
    }
    let changed = false;
    const listeners = body.listeners.map((listener) => {
      if (listener.follow?.edgeId && removedPathIds.has(listener.follow.edgeId)) {
        changed = true;
        const { follow: _removed, ...rest } = listener;
        return rest;
      }
      return listener;
    });
    if (!changed) {
      return beat;
    }
    return {
      ...beat,
      body: {
        ...body,
        listeners,
      },
    };
  });
}

export function deleteBeatPath(
  document: StoryGraphDocument,
  pathId: string,
): StoryGraphDocument {
  const path = document.edges.beat.find((item) => item.id === pathId);
  if (!path) {
    return document;
  }
  const removedPathIds = new Set([pathId]);
  const beatsWithoutLegacy = stripFollowEdgeReactions(document.beats, removedPathIds);
  const beats = stripLiveSetFollowEdges(beatsWithoutLegacy, removedPathIds);
  let next: StoryGraphDocument = {
    ...document,
    beats,
    edges: {
      ...document.edges,
      beat: document.edges.beat.filter((item) => item.id !== pathId),
    },
  };
  next = pruneBeatPathAnchors(next);
  return next;
}

export function crossScenePathsFromScene(
  document: StoryGraphDocument,
  sceneId: string,
): StoryGraphDocument["edges"]["beat"] {
  const beatIds = new Set(beatsForScene(document, sceneId).map((beat) => beat.id));
  return document.edges.beat.filter((path) => {
    if (!path.toBeatId || !beatIds.has(path.fromBeatId)) {
      return false;
    }
    const from = beatById(document, path.fromBeatId);
    const to = beatById(document, path.toBeatId);
    return Boolean(from && to && from.sceneId !== to.sceneId);
  });
}

function pickNeighborId(ordered: string[], removedId: string): string {
  const idx = ordered.indexOf(removedId);
  for (let i = idx + 1; i < ordered.length; i++) {
    if (ordered[i] !== removedId) {
      return ordered[i]!;
    }
  }
  for (let i = idx - 1; i >= 0; i--) {
    if (ordered[i] !== removedId) {
      return ordered[i]!;
    }
  }
  return ordered.find((id) => id !== removedId)!;
}

export function listScenesInOutlineOrder(document: StoryGraphDocument): string[] {
  const acts = [...document.acts].sort(
    (left, right) => (left.order ?? 0) - (right.order ?? 0),
  );
  const ids: string[] = [];
  for (const act of acts) {
    for (const scene of listScenesForAct(document, act.id)) {
      ids.push(scene.id);
    }
  }
  return ids;
}

export function beatsInSceneOutlineOrder(
  document: StoryGraphDocument,
  sceneId: string,
): string[] {
  return document.beats.filter((beat) => beat.sceneId === sceneId).map((beat) => beat.id);
}

function actIdForScene(document: StoryGraphDocument, sceneId: string): string | undefined {
  const edge = document.edges.actScene.find((item) => item.toSceneId === sceneId);
  if (edge) {
    return edge.fromActId;
  }
  if (document.entry.sceneId === sceneId) {
    return document.entry.actId;
  }
  return document.acts[0]?.id;
}

export function successorSceneIdAfterDelete(
  document: StoryGraphDocument,
  sceneId: string,
): string | null {
  if (document.scenes.length <= 1) {
    return null;
  }
  const ordered = listScenesInOutlineOrder(document);
  if (document.entry.sceneId === sceneId) {
    return pickNeighborId(ordered, sceneId);
  }
  const actId = actIdForScene(document, sceneId);
  if (actId) {
    const actOrder = listScenesForAct(document, actId).map((scene) => scene.id);
    const remainingInAct = actOrder.filter((id) => id !== sceneId);
    if (remainingInAct.length > 0) {
      return pickNeighborId(actOrder, sceneId);
    }
  }
  return pickNeighborId(ordered, sceneId);
}

export function successorBeatIdAfterDelete(
  document: StoryGraphDocument,
  sceneId: string,
  beatId: string,
): string | null {
  const beats = beatsInSceneOutlineOrder(document, sceneId);
  if (beats.length <= 1) {
    return null;
  }
  return pickNeighborId(beats, beatId);
}

function stripFollowEdgeReactions(
  beats: StoryGraphDocument["beats"],
  removedPathIds: Set<string>,
): StoryGraphDocument["beats"] {
  return beats.map((beat) => {
    if (!beat.reactions?.length) {
      return beat;
    }
    const reactions = beat.reactions
      .map((reaction) => ({
        ...reaction,
        do: reaction.do.filter(
          (action) =>
            !(
              action.op === "followEdge" && removedPathIds.has(action.edgeId)
            ),
        ),
      }))
      .filter((reaction) => reaction.do.length > 0);
    return {
      ...beat,
      reactions: reactions.length > 0 ? reactions : undefined,
    };
  });
}

export function deleteScene(
  document: StoryGraphDocument,
  sceneId: string,
): StoryGraphDocument {
  if (document.scenes.length <= 1) {
    return document;
  }
  if (!document.scenes.some((scene) => scene.id === sceneId)) {
    return document;
  }

  const removedBeatIds = new Set(
    beatsForScene(document, sceneId).map((beat) => beat.id),
  );
  const removedPathIds = new Set(
    document.edges.beat
      .filter(
        (path) =>
          removedBeatIds.has(path.fromBeatId) ||
          (path.toBeatId != null && removedBeatIds.has(path.toBeatId)),
      )
      .map((path) => path.id),
  );

  let next: StoryGraphDocument = {
    ...document,
    scenes: document.scenes.filter((scene) => scene.id !== sceneId),
    beats: document.beats.filter((beat) => !removedBeatIds.has(beat.id)),
    edges: {
      actScene: document.edges.actScene.filter((edge) => edge.toSceneId !== sceneId),
      sceneBeat: document.edges.sceneBeat.filter(
        (edge) =>
          edge.fromSceneId !== sceneId && !removedBeatIds.has(edge.toBeatId),
      ),
      beat: document.edges.beat.filter((path) => !removedPathIds.has(path.id)),
    },
  };

  next = {
    ...next,
    beats: stripFollowEdgeReactions(next.beats, removedPathIds),
  };
  next = removeSceneLayoutHints(next, sceneId);
  next = pruneBeatPathAnchors(next);

  if (document.entry.sceneId === sceneId) {
    const successorSceneId = successorSceneIdAfterDelete(document, sceneId);
    if (!successorSceneId) {
      return document;
    }
    const successorScene = next.scenes.find((scene) => scene.id === successorSceneId);
    if (!successorScene) {
      return document;
    }
    const actId = actIdForScene(document, successorSceneId) ?? document.entry.actId;
    next = {
      ...next,
      entry: {
        actId,
        sceneId: successorSceneId,
        beatId: successorScene.entryBeatId,
      },
    };
    next = ensureSingleActSceneEdge(next);
  } else if (removedBeatIds.has(document.entry.beatId)) {
    const entryScene = next.scenes.find((scene) => scene.id === document.entry.sceneId);
    if (entryScene) {
      next = {
        ...next,
        entry: {
          ...next.entry,
          beatId: entryScene.entryBeatId,
        },
      };
    }
  }

  return next;
}

export function deleteBeat(
  document: StoryGraphDocument,
  beatId: string,
): StoryGraphDocument {
  const beat = beatById(document, beatId);
  if (!beat) {
    return document;
  }
  const sceneId = beat.sceneId;
  if (beatsForScene(document, sceneId).length <= 1) {
    return document;
  }

  const removedPathIds = new Set(
    document.edges.beat
      .filter(
        (path) =>
          path.fromBeatId === beatId ||
          (path.toBeatId != null && path.toBeatId === beatId),
      )
      .map((path) => path.id),
  );

  let next: StoryGraphDocument = {
    ...document,
    beats: document.beats.filter((item) => item.id !== beatId),
    edges: {
      ...document.edges,
      sceneBeat: document.edges.sceneBeat.filter((edge) => edge.toBeatId !== beatId),
      beat: document.edges.beat.filter((path) => !removedPathIds.has(path.id)),
    },
  };

  next = {
    ...next,
    beats: stripFollowEdgeReactions(next.beats, removedPathIds),
  };
  next = removeBeatNodeLayout(next, sceneId, beatId);
  if (removedPathIds.size > 0) {
    next = pruneBeatPathAnchors(next);
  }

  const scene = next.scenes.find((item) => item.id === sceneId);
  if (scene?.entryBeatId === beatId) {
    const newEntryBeatId = successorBeatIdAfterDelete(document, sceneId, beatId);
    if (!newEntryBeatId) {
      return document;
    }
    next = {
      ...next,
      scenes: next.scenes.map((item) =>
        item.id === sceneId ? { ...item, entryBeatId: newEntryBeatId } : item,
      ),
    };
  }

  if (document.entry.beatId === beatId) {
    const entryScene = next.scenes.find((item) => item.id === document.entry.sceneId);
    if (entryScene) {
      next = {
        ...next,
        entry: {
          ...next.entry,
          beatId: entryScene.entryBeatId,
        },
      };
    }
  }

  return next;
}

export type EntityAttributeDefinition = {
  machineName: string;
  label: string;
  valueType: "string" | "integer" | "number" | "boolean";
};

function withSceneDefinitions(
  document: StoryGraphDocument,
  definitions: EntityAttributeDefinition[],
): StoryGraphDocument {
  const current = document.entityAttributeDefinitions ?? {
    story: [],
    act: [],
    scene: [],
    beat: [],
    character: [],
    location: [],
  };
  return {
    ...document,
    entityAttributeDefinitions: {
      ...current,
      scene: definitions,
    },
  };
}

export function addSceneAttributeDefinition(
  document: StoryGraphDocument,
  definition: EntityAttributeDefinition,
): StoryGraphDocument {
  const current = (document.entityAttributeDefinitions?.scene ??
    []) as EntityAttributeDefinition[];
  return withSceneDefinitions(document, [...current, definition]);
}

export function updateSceneAttributeDefinition(
  document: StoryGraphDocument,
  machineName: string,
  patch: Partial<Pick<EntityAttributeDefinition, "label" | "valueType" | "machineName">>,
): StoryGraphDocument {
  const current = (document.entityAttributeDefinitions?.scene ??
    []) as EntityAttributeDefinition[];
  return withSceneDefinitions(
    document,
    current.map((item) =>
      item.machineName === machineName ? { ...item, ...patch } : item,
    ),
  );
}

export function updateSceneAttributeDefinitionWithTypeChange(
  document: StoryGraphDocument,
  machineName: string,
  patch: Partial<Pick<EntityAttributeDefinition, "label" | "valueType" | "machineName">>,
): StoryGraphDocument {
  const current = (document.entityAttributeDefinitions?.scene ??
    []) as EntityAttributeDefinition[];
  const existing = current.find((item) => item.machineName === machineName);
  if (patch.valueType && existing && patch.valueType !== existing.valueType) {
    const withType = changeAttributeDefinitionValueType(
      document,
      "scene",
      machineName,
      patch.valueType,
    );
    return updateSceneAttributeDefinition(withType, machineName, {
      label: patch.label,
      valueType: patch.valueType,
    });
  }
  return updateSceneAttributeDefinition(document, machineName, patch);
}

export function removeSceneAttributeDefinition(
  document: StoryGraphDocument,
  machineName: string,
): StoryGraphDocument {
  const current = (document.entityAttributeDefinitions?.scene ??
    []) as EntityAttributeDefinition[];
  let next = withSceneDefinitions(
    document,
    current.filter((item) => item.machineName !== machineName),
  );
  next = {
    ...next,
    scenes: next.scenes.map((scene) => {
      const values = scene.attributeValues;
      if (!values || !Object.prototype.hasOwnProperty.call(values, machineName)) {
        return scene;
      }
      const { [machineName]: _removed, ...rest } = values;
      return {
        ...scene,
        attributeValues: Object.keys(rest).length > 0 ? rest : undefined,
      };
    }),
  };
  return next;
}

export function setSceneAttributeValue(
  document: StoryGraphDocument,
  sceneId: string,
  machineName: string,
  value: string | number | boolean | undefined,
): StoryGraphDocument {
  return {
    ...document,
    scenes: document.scenes.map((scene) => {
      if (scene.id !== sceneId) {
        return scene;
      }
      const prior = { ...(scene.attributeValues ?? {}) };
      if (value === undefined) {
        delete prior[machineName];
      } else {
        prior[machineName] = value;
      }
      return {
        ...scene,
        attributeValues: Object.keys(prior).length > 0 ? prior : undefined,
      };
    }),
  };
}

function withBeatDefinitions(
  document: StoryGraphDocument,
  definitions: EntityAttributeDefinition[],
): StoryGraphDocument {
  const current = document.entityAttributeDefinitions ?? {
    story: [],
    act: [],
    scene: [],
    beat: [],
    character: [],
    location: [],
  };
  return {
    ...document,
    entityAttributeDefinitions: {
      ...current,
      beat: definitions,
    },
  };
}

export function addBeatAttributeDefinition(
  document: StoryGraphDocument,
  definition: EntityAttributeDefinition,
): StoryGraphDocument {
  const current = (document.entityAttributeDefinitions?.beat ??
    []) as EntityAttributeDefinition[];
  return withBeatDefinitions(document, [...current, definition]);
}

export function updateBeatAttributeDefinition(
  document: StoryGraphDocument,
  machineName: string,
  patch: Partial<Pick<EntityAttributeDefinition, "label" | "valueType" | "machineName">>,
): StoryGraphDocument {
  const current = (document.entityAttributeDefinitions?.beat ??
    []) as EntityAttributeDefinition[];
  return withBeatDefinitions(
    document,
    current.map((item) =>
      item.machineName === machineName ? { ...item, ...patch } : item,
    ),
  );
}

export function updateBeatAttributeDefinitionWithTypeChange(
  document: StoryGraphDocument,
  machineName: string,
  patch: Partial<Pick<EntityAttributeDefinition, "label" | "valueType" | "machineName">>,
): StoryGraphDocument {
  const current = (document.entityAttributeDefinitions?.beat ??
    []) as EntityAttributeDefinition[];
  const existing = current.find((item) => item.machineName === machineName);
  if (patch.valueType && existing && patch.valueType !== existing.valueType) {
    const withType = changeAttributeDefinitionValueType(
      document,
      "beat",
      machineName,
      patch.valueType,
    );
    return updateBeatAttributeDefinition(withType, machineName, {
      label: patch.label,
      valueType: patch.valueType,
    });
  }
  return updateBeatAttributeDefinition(document, machineName, patch);
}

export function removeBeatAttributeDefinition(
  document: StoryGraphDocument,
  machineName: string,
): StoryGraphDocument {
  const current = (document.entityAttributeDefinitions?.beat ??
    []) as EntityAttributeDefinition[];
  let next = withBeatDefinitions(
    document,
    current.filter((item) => item.machineName !== machineName),
  );
  next = {
    ...next,
    beats: next.beats.map((beat) => {
      const values = beat.attributeValues;
      if (!values || !Object.prototype.hasOwnProperty.call(values, machineName)) {
        return beat;
      }
      const { [machineName]: _removed, ...rest } = values;
      return {
        ...beat,
        attributeValues: Object.keys(rest).length > 0 ? rest : undefined,
      };
    }),
  };
  return next;
}

export function setBeatAttributeValue(
  document: StoryGraphDocument,
  beatId: string,
  machineName: string,
  value: string | number | boolean | undefined,
): StoryGraphDocument {
  return {
    ...document,
    beats: document.beats.map((beat) => {
      if (beat.id !== beatId) {
        return beat;
      }
      const prior = { ...(beat.attributeValues ?? {}) };
      if (value === undefined) {
        delete prior[machineName];
      } else {
        prior[machineName] = value;
      }
      return {
        ...beat,
        attributeValues: Object.keys(prior).length > 0 ? prior : undefined,
      };
    }),
  };
}

export function setActName(
  document: StoryGraphDocument,
  actId: string,
  name: string,
): StoryGraphDocument {
  return {
    ...document,
    acts: document.acts.map((act) =>
      act.id === actId ? { ...act, name, title: name } : act,
    ),
  };
}

export function setActMachineId(
  document: StoryGraphDocument,
  actId: string,
  id: string,
  idOverride: boolean,
): StoryGraphDocument {
  const act = document.acts.find((item) => item.id === actId);
  if (!act) {
    return document;
  }

  if (actId === id) {
    return {
      ...document,
      acts: document.acts.map((item) =>
        item.id === actId ? { ...item, identity: { idOverride } } : item,
      ),
    };
  }

  if (document.acts.some((item) => item.id === id)) {
    return {
      ...document,
      acts: document.acts.map((item) =>
        item.id === actId ? { ...item, identity: { idOverride } } : item,
      ),
    };
  }

  const renamed = renameEntityId(
    document as unknown as StoryDocument,
    "act",
    actId,
    id,
  ) as StoryGraphDocument;

  return {
    ...renamed,
    acts: renamed.acts.map((item) =>
      item.id === id ? { ...item, identity: { idOverride } } : item,
    ),
  };
}

export function resetActIdFromName(
  document: StoryGraphDocument,
  actId: string,
): StoryGraphDocument {
  const act = document.acts.find((item) => item.id === actId);
  if (!act) {
    return document;
  }
  const label = act.name?.trim() || act.title?.trim() || "";
  const slug = snakeCaseFromLabel(label);
  if (!slug.length) {
    return {
      ...document,
      acts: document.acts.map((item) =>
        item.id === actId ? { ...item, identity: { idOverride: false } } : item,
      ),
    };
  }
  return setActMachineId(document, actId, slug, false);
}

function withActDefinitions(
  document: StoryGraphDocument,
  definitions: EntityAttributeDefinition[],
): StoryGraphDocument {
  const current = document.entityAttributeDefinitions ?? {
    story: [],
    act: [],
    scene: [],
    beat: [],
    character: [],
    location: [],
  };
  return {
    ...document,
    entityAttributeDefinitions: {
      ...current,
      act: definitions,
    },
  };
}

export function addActAttributeDefinition(
  document: StoryGraphDocument,
  definition: EntityAttributeDefinition,
): StoryGraphDocument {
  const current = (document.entityAttributeDefinitions?.act ??
    []) as EntityAttributeDefinition[];
  return withActDefinitions(document, [...current, definition]);
}

export function updateActAttributeDefinition(
  document: StoryGraphDocument,
  machineName: string,
  patch: Partial<Pick<EntityAttributeDefinition, "label" | "valueType" | "machineName">>,
): StoryGraphDocument {
  const current = (document.entityAttributeDefinitions?.act ??
    []) as EntityAttributeDefinition[];
  return withActDefinitions(
    document,
    current.map((item) =>
      item.machineName === machineName ? { ...item, ...patch } : item,
    ),
  );
}

export function updateActAttributeDefinitionWithTypeChange(
  document: StoryGraphDocument,
  machineName: string,
  patch: Partial<Pick<EntityAttributeDefinition, "label" | "valueType" | "machineName">>,
): StoryGraphDocument {
  const current = (document.entityAttributeDefinitions?.act ??
    []) as EntityAttributeDefinition[];
  const existing = current.find((item) => item.machineName === machineName);
  if (patch.valueType && existing && patch.valueType !== existing.valueType) {
    const withType = changeAttributeDefinitionValueType(
      document,
      "act",
      machineName,
      patch.valueType,
    );
    return updateActAttributeDefinition(withType, machineName, {
      label: patch.label,
      valueType: patch.valueType,
    });
  }
  return updateActAttributeDefinition(document, machineName, patch);
}

export function removeActAttributeDefinition(
  document: StoryGraphDocument,
  machineName: string,
): StoryGraphDocument {
  const current = (document.entityAttributeDefinitions?.act ??
    []) as EntityAttributeDefinition[];
  let next = withActDefinitions(
    document,
    current.filter((item) => item.machineName !== machineName),
  );
  next = {
    ...next,
    acts: next.acts.map((act) => {
      const values = act.attributeValues;
      if (!values || !Object.prototype.hasOwnProperty.call(values, machineName)) {
        return act;
      }
      const { [machineName]: _removed, ...rest } = values;
      return {
        ...act,
        attributeValues: Object.keys(rest).length > 0 ? rest : undefined,
      };
    }),
  };
  return next;
}

export function setActAttributeValue(
  document: StoryGraphDocument,
  actId: string,
  machineName: string,
  value: string | number | boolean | undefined,
): StoryGraphDocument {
  return {
    ...document,
    acts: document.acts.map((act) => {
      if (act.id !== actId) {
        return act;
      }
      const prior = { ...(act.attributeValues ?? {}) };
      if (value === undefined) {
        delete prior[machineName];
      } else {
        prior[machineName] = value;
      }
      return {
        ...act,
        attributeValues: Object.keys(prior).length > 0 ? prior : undefined,
      };
    }),
  };
}

function withStoryDefinitions(
  document: StoryGraphDocument,
  definitions: EntityAttributeDefinition[],
): StoryGraphDocument {
  const current = document.entityAttributeDefinitions ?? {
    story: [],
    act: [],
    scene: [],
    beat: [],
    character: [],
    location: [],
  };
  return {
    ...document,
    entityAttributeDefinitions: {
      ...current,
      story: definitions,
    },
  };
}

export function addStoryAttributeDefinition(
  document: StoryGraphDocument,
  definition: EntityAttributeDefinition,
): StoryGraphDocument {
  const current = (document.entityAttributeDefinitions?.story ??
    []) as EntityAttributeDefinition[];
  return withStoryDefinitions(document, [...current, definition]);
}

export function updateStoryAttributeDefinition(
  document: StoryGraphDocument,
  machineName: string,
  patch: Partial<Pick<EntityAttributeDefinition, "label" | "valueType" | "machineName">>,
): StoryGraphDocument {
  const current = (document.entityAttributeDefinitions?.story ??
    []) as EntityAttributeDefinition[];
  return withStoryDefinitions(
    document,
    current.map((item) =>
      item.machineName === machineName ? { ...item, ...patch } : item,
    ),
  );
}

export function updateStoryAttributeDefinitionWithTypeChange(
  document: StoryGraphDocument,
  machineName: string,
  patch: Partial<Pick<EntityAttributeDefinition, "label" | "valueType" | "machineName">>,
): StoryGraphDocument {
  const current = (document.entityAttributeDefinitions?.story ??
    []) as EntityAttributeDefinition[];
  const existing = current.find((item) => item.machineName === machineName);
  if (patch.valueType && existing && patch.valueType !== existing.valueType) {
    const withType = changeAttributeDefinitionValueType(
      document,
      "story",
      machineName,
      patch.valueType,
    );
    return updateStoryAttributeDefinition(withType, machineName, {
      label: patch.label,
      valueType: patch.valueType,
    });
  }
  return updateStoryAttributeDefinition(document, machineName, patch);
}

export function removeStoryAttributeDefinition(
  document: StoryGraphDocument,
  machineName: string,
): StoryGraphDocument {
  const current = (document.entityAttributeDefinitions?.story ??
    []) as EntityAttributeDefinition[];
  let next = withStoryDefinitions(
    document,
    current.filter((item) => item.machineName !== machineName),
  );
  const values = next.storyAttributeValues;
  if (values && Object.prototype.hasOwnProperty.call(values, machineName)) {
    const { [machineName]: _removed, ...rest } = values;
    next = {
      ...next,
      storyAttributeValues: Object.keys(rest).length > 0 ? rest : undefined,
    };
  }
  return next;
}

export function setStoryAttributeValue(
  document: StoryGraphDocument,
  machineName: string,
  value: string | number | boolean | undefined,
): StoryGraphDocument {
  const prior = { ...(document.storyAttributeValues ?? {}) };
  if (value === undefined) {
    delete prior[machineName];
  } else {
    prior[machineName] = value;
  }
  return {
    ...document,
    storyAttributeValues: Object.keys(prior).length > 0 ? prior : undefined,
  };
}

export function listStorySets(document: StoryGraphDocument): StorySetRecord[] {
  return document.libraries.sets ?? [];
}

export function sceneAttachedSets(
  document: StoryGraphDocument,
  sceneId: string,
): StorySetRecord[] {
  const scene = document.scenes.find((item) => item.id === sceneId);
  if (!scene) {
    return [];
  }
  const library = listStorySets(document);
  return (scene.attachedSetIds ?? [])
    .map((id) => library.find((set) => set.id === id))
    .filter((set): set is NonNullable<typeof set> => set != null);
}

type SceneWithSets = StoryGraphDocument["scenes"][number];

export function hasValidActiveSet(
  document: StoryGraphDocument,
  scene: SceneWithSets,
): boolean {
  const activeId = scene.activeSetId;
  if (activeId == null || !String(activeId).length) {
    return false;
  }
  const attached = scene.attachedSetIds ?? [];
  if (!attached.includes(activeId)) {
    return false;
  }
  return (document.libraries.sets ?? []).some((set) => set.id === activeId);
}

export type CreateSetAndAttachInput = {
  name: string;
  id: string;
  idOverride?: boolean;
};

export function createSetAndAttach(
  document: StoryGraphDocument,
  sceneId: string,
  input: CreateSetAndAttachInput,
): StoryGraphDocument {
  const scene = document.scenes.find((item) => item.id === sceneId);
  if (!scene) {
    return document;
  }

  const setId = input.id.trim();
  const name = input.name.trim();
  if (!setId.length || !ENTITY_ID_PATTERN.test(setId)) {
    return document;
  }

  const librarySets = document.libraries.sets ?? [];
  if (librarySets.some((set) => set.id === setId)) {
    return document;
  }

  const newSet = {
    id: setId,
    name,
    identity: { idOverride: input.idOverride ?? false },
    locations: [],
  };

  const attached = [...(scene.attachedSetIds ?? [])];
  if (!attached.includes(setId)) {
    attached.push(setId);
  }

  const shouldActivate = !hasValidActiveSet(document, scene);
  const nextScene: SceneWithSets = {
    ...scene,
    attachedSetIds: attached,
    ...(shouldActivate ? { activeSetId: setId } : {}),
  };

  return {
    ...document,
    libraries: {
      ...document.libraries,
      sets: [...librarySets, newSet],
    },
    scenes: document.scenes.map((item) => (item.id === sceneId ? nextScene : item)),
  };
}

export type CreateLocationOnSetInput = {
  name: string;
  id: string;
  idOverride?: boolean;
};

export function listLocationsOnSet(
  document: StoryGraphDocument,
  setId: string,
): StoryLocationRecord[] {
  const set = (document.libraries.sets ?? []).find((item) => item.id === setId);
  return set?.locations ?? [];
}

export function createLocationOnSet(
  document: StoryGraphDocument,
  setId: string,
  input: CreateLocationOnSetInput,
): StoryGraphDocument {
  const sets = document.libraries.sets ?? [];
  const setIndex = sets.findIndex((item) => item.id === setId);
  if (setIndex < 0) {
    return document;
  }

  const locationId = input.id.trim();
  const name = input.name.trim();
  if (!locationId.length || !ENTITY_ID_PATTERN.test(locationId)) {
    return document;
  }

  const existing = sets[setIndex]!.locations ?? [];
  if (existing.some((location) => location.id === locationId)) {
    return document;
  }

  const newLocation: StoryLocationRecord = {
    id: locationId,
    name,
    identity: { idOverride: input.idOverride ?? false },
  };

  const nextSet = {
    ...sets[setIndex]!,
    locations: [...existing, newLocation],
  };

  const nextSets = [...sets];
  nextSets[setIndex] = nextSet;

  return {
    ...document,
    libraries: {
      ...document.libraries,
      sets: nextSets,
    },
  };
}

export function setLocationName(
  document: StoryGraphDocument,
  setId: string,
  locationId: string,
  name: string,
): StoryGraphDocument {
  const sets = document.libraries.sets ?? [];
  const setIndex = sets.findIndex((item) => item.id === setId);
  if (setIndex < 0) {
    return document;
  }
  const locations = sets[setIndex]!.locations ?? [];
  if (!locations.some((location) => location.id === locationId)) {
    return document;
  }
  const nextLocations = locations.map((location) =>
    location.id === locationId ? { ...location, name } : location,
  );
  const nextSets = [...sets];
  nextSets[setIndex] = { ...sets[setIndex]!, locations: nextLocations };
  return {
    ...document,
    libraries: {
      ...document.libraries,
      sets: nextSets,
    },
  };
}

export function setLocationMachineId(
  document: StoryGraphDocument,
  setId: string,
  locationId: string,
  id: string,
  idOverride: boolean,
): StoryGraphDocument {
  const sets = document.libraries.sets ?? [];
  const set = sets.find((item) => item.id === setId);
  if (!set) {
    return document;
  }
  const locations = set.locations ?? [];
  const location = locations.find((item) => item.id === locationId);
  if (!location) {
    return document;
  }

  if (locationId === id) {
    return updateLocationIdentity(document, setId, locationId, idOverride);
  }

  if (locations.some((item) => item.id === id)) {
    return updateLocationIdentity(document, setId, locationId, idOverride);
  }

  const renamed = renameLocationId(
    document as unknown as StoryDocument,
    setId,
    locationId,
    id,
  ) as StoryGraphDocument;

  return updateLocationIdentity(renamed, setId, id, idOverride);
}

function updateLocationIdentity(
  document: StoryGraphDocument,
  setId: string,
  locationId: string,
  idOverride: boolean,
): StoryGraphDocument {
  const sets = document.libraries.sets ?? [];
  const setIndex = sets.findIndex((item) => item.id === setId);
  if (setIndex < 0) {
    return document;
  }
  const nextLocations = (sets[setIndex]!.locations ?? []).map((location) =>
    location.id === locationId ? { ...location, identity: { idOverride } } : location,
  );
  const nextSets = [...sets];
  nextSets[setIndex] = { ...sets[setIndex]!, locations: nextLocations };
  return {
    ...document,
    libraries: {
      ...document.libraries,
      sets: nextSets,
    },
  };
}

export function resetLocationIdFromName(
  document: StoryGraphDocument,
  setId: string,
  locationId: string,
): StoryGraphDocument {
  const sets = document.libraries.sets ?? [];
  const set = sets.find((item) => item.id === setId);
  const location = set?.locations?.find((item) => item.id === locationId);
  if (!set || !location) {
    return document;
  }
  const label = location.name?.trim() || location.title?.trim() || "";
  const slug = snakeCaseFromLabel(label);
  if (!slug.length) {
    return updateLocationIdentity(document, setId, locationId, false);
  }
  return setLocationMachineId(document, setId, locationId, slug, false);
}

export function deleteLocationFromSet(
  document: StoryGraphDocument,
  setId: string,
  locationId: string,
): StoryGraphDocument {
  const sets = document.libraries.sets ?? [];
  const setIndex = sets.findIndex((item) => item.id === setId);
  if (setIndex < 0) {
    return document;
  }
  const locations = sets[setIndex]!.locations ?? [];
  if (!locations.some((location) => location.id === locationId)) {
    return document;
  }
  const nextSets = [...sets];
  nextSets[setIndex] = {
    ...sets[setIndex]!,
    locations: locations.filter((location) => location.id !== locationId),
  };
  return {
    ...document,
    libraries: {
      ...document.libraries,
      sets: nextSets,
    },
  };
}

export function attachSetToScene(
  document: StoryGraphDocument,
  sceneId: string,
  setId: string,
): StoryGraphDocument {
  const scene = document.scenes.find((item) => item.id === sceneId);
  if (!scene) {
    return document;
  }

  const trimmedId = setId.trim();
  if (!trimmedId.length) {
    return document;
  }

  const librarySets = document.libraries.sets ?? [];
  if (!librarySets.some((set) => set.id === trimmedId)) {
    return document;
  }

  const attached = [...(scene.attachedSetIds ?? [])];
  if (attached.includes(trimmedId)) {
    return document;
  }
  attached.push(trimmedId);

  const shouldActivate = !hasValidActiveSet(document, scene);
  let nextDocument: StoryGraphDocument = {
    ...document,
    scenes: document.scenes.map((item) =>
      item.id === sceneId
        ? {
            ...scene,
            attachedSetIds: attached,
            ...(shouldActivate ? { activeSetId: trimmedId } : {}),
          }
        : item,
    ),
  };
  nextDocument = ensurePlayStartDefaultsForAttachment(nextDocument, sceneId);
  return nextDocument;
}

export function setSceneActiveSet(
  document: StoryGraphDocument,
  sceneId: string,
  setId: string,
): StoryGraphDocument {
  const scene = document.scenes.find((item) => item.id === sceneId);
  if (!scene) {
    return document;
  }

  const trimmedId = setId.trim();
  if (!trimmedId.length) {
    return document;
  }

  const attached = scene.attachedSetIds ?? [];
  if (!attached.includes(trimmedId)) {
    return document;
  }

  if (scene.activeSetId === trimmedId) {
    return document;
  }

  const nextScene: SceneWithSets = {
    ...scene,
    activeSetId: trimmedId,
  };

  return {
    ...document,
    scenes: document.scenes.map((item) => (item.id === sceneId ? nextScene : item)),
  };
}

export function detachSetFromScene(
  document: StoryGraphDocument,
  sceneId: string,
  setId: string,
): StoryGraphDocument {
  const scene = document.scenes.find((item) => item.id === sceneId);
  if (!scene) {
    return document;
  }

  const trimmedId = setId.trim();
  if (!trimmedId.length) {
    return document;
  }

  const attached = [...(scene.attachedSetIds ?? [])];
  if (!attached.includes(trimmedId)) {
    return document;
  }

  const nextAttached = attached.filter((id) => id !== trimmedId);
  const wasActive = scene.activeSetId === trimmedId;

  let nextDocument: StoryGraphDocument = {
    ...document,
    scenes: document.scenes.map((item) =>
      item.id === sceneId
        ? wasActive
          ? {
              ...scene,
              attachedSetIds: nextAttached,
              activeSetId: nextAttached[0],
            }
          : {
              ...scene,
              attachedSetIds: nextAttached,
            }
        : item,
    ),
  };
  nextDocument = prunePlayStartForDetachedSet(nextDocument, sceneId, trimmedId);
  return nextDocument;
}

export function setSetName(
  document: StoryGraphDocument,
  setId: string,
  name: string,
): StoryGraphDocument {
  const sets = document.libraries.sets ?? [];
  if (!sets.some((set) => set.id === setId)) {
    return document;
  }
  return {
    ...document,
    libraries: {
      ...document.libraries,
      sets: sets.map((set) => (set.id === setId ? { ...set, name } : set)),
    },
  };
}

export function setSetMachineId(
  document: StoryGraphDocument,
  setId: string,
  id: string,
  idOverride: boolean,
): StoryGraphDocument {
  const sets = document.libraries.sets ?? [];
  const set = sets.find((item) => item.id === setId);
  if (!set) {
    return document;
  }

  if (setId === id) {
    return {
      ...document,
      libraries: {
        ...document.libraries,
        sets: sets.map((item) =>
          item.id === setId ? { ...item, identity: { idOverride } } : item,
        ),
      },
    };
  }

  if (sets.some((item) => item.id === id)) {
    return {
      ...document,
      libraries: {
        ...document.libraries,
        sets: sets.map((item) =>
          item.id === setId ? { ...item, identity: { idOverride } } : item,
        ),
      },
    };
  }

  const renamed = renameSetId(
    document as unknown as StoryDocument,
    setId,
    id,
  ) as StoryGraphDocument;

  return {
    ...renamed,
    libraries: {
      ...renamed.libraries,
      sets: (renamed.libraries.sets ?? []).map((item) =>
        item.id === id ? { ...item, identity: { idOverride } } : item,
      ),
    },
  };
}

export function resetSetIdFromName(
  document: StoryGraphDocument,
  setId: string,
): StoryGraphDocument {
  const sets = document.libraries.sets ?? [];
  const set = sets.find((item) => item.id === setId);
  if (!set) {
    return document;
  }
  const label = set.name?.trim() || set.title?.trim() || "";
  const slug = snakeCaseFromLabel(label);
  if (!slug.length) {
    return {
      ...document,
      libraries: {
        ...document.libraries,
        sets: sets.map((item) =>
          item.id === setId ? { ...item, identity: { idOverride: false } } : item,
        ),
      },
    };
  }
  return setSetMachineId(document, setId, slug, false);
}

export function listStoryCharacters(document: StoryGraphDocument): StoryCharacterRecord[] {
  return document.libraries.characters ?? [];
}

export type SceneAttachedCharacterRow = {
  id: string;
  character: StoryCharacterRecord | null;
  isOrphan: boolean;
};

export function sceneAttachedCharacterRows(
  document: StoryGraphDocument,
  sceneId: string,
): SceneAttachedCharacterRow[] {
  const scene = document.scenes.find((item) => item.id === sceneId);
  if (!scene) {
    return [];
  }
  const library = listStoryCharacters(document);
  return (scene.attachedCharacterIds ?? []).map((id) => {
    const character = library.find((item) => item.id === id) ?? null;
    return {
      id,
      character,
      isOrphan: character == null,
    };
  });
}

export function characterAttachableCandidates(
  document: StoryGraphDocument,
  sceneId: string,
): StoryCharacterRecord[] {
  const scene = document.scenes.find((item) => item.id === sceneId);
  if (!scene) {
    return [];
  }
  const attached = new Set(scene.attachedCharacterIds ?? []);
  return listStoryCharacters(document).filter((character) => !attached.has(character.id));
}

export function attachCharacterToScene(
  document: StoryGraphDocument,
  sceneId: string,
  characterId: string,
): StoryGraphDocument {
  const scene = document.scenes.find((item) => item.id === sceneId);
  if (!scene) {
    return document;
  }

  const trimmedId = characterId.trim();
  if (!trimmedId.length) {
    return document;
  }

  const libraryCharacters = document.libraries.characters ?? [];
  if (!libraryCharacters.some((character) => character.id === trimmedId)) {
    return document;
  }

  const attached = [...(scene.attachedCharacterIds ?? [])];
  if (attached.includes(trimmedId)) {
    return document;
  }
  attached.push(trimmedId);

  let nextDocument: StoryGraphDocument = {
    ...document,
    scenes: document.scenes.map((item) =>
      item.id === sceneId ? { ...scene, attachedCharacterIds: attached } : item,
    ),
  };
  nextDocument = ensurePlayStartDefaultsForAttachment(nextDocument, sceneId);
  return nextDocument;
}

export function detachCharacterFromScene(
  document: StoryGraphDocument,
  sceneId: string,
  characterId: string,
): StoryGraphDocument {
  const scene = document.scenes.find((item) => item.id === sceneId);
  if (!scene) {
    return document;
  }

  const trimmedId = characterId.trim();
  if (!trimmedId.length) {
    return document;
  }

  const attached = scene.attachedCharacterIds ?? [];
  if (!attached.includes(trimmedId)) {
    return document;
  }

  let nextDocument: StoryGraphDocument = {
    ...document,
    scenes: document.scenes.map((item) =>
      item.id === sceneId
        ? {
            ...scene,
            attachedCharacterIds: attached.filter((id) => id !== trimmedId),
          }
        : item,
    ),
  };
  nextDocument = prunePlayStartForDetachedCharacter(nextDocument, sceneId, trimmedId);
  return nextDocument;
}

export type CreateCharacterAndAttachInput = {
  name: string;
  id: string;
  idOverride?: boolean;
};

export function setCharacterName(
  document: StoryGraphDocument,
  characterId: string,
  name: string,
): StoryGraphDocument {
  const characters = document.libraries.characters ?? [];
  if (!characters.some((character) => character.id === characterId)) {
    return document;
  }
  return {
    ...document,
    libraries: {
      ...document.libraries,
      characters: characters.map((character) =>
        character.id === characterId ? { ...character, name } : character,
      ),
    },
  };
}

function withCharacterDefinitions(
  document: StoryGraphDocument,
  definitions: EntityAttributeDefinition[],
): StoryGraphDocument {
  const current = document.entityAttributeDefinitions ?? {
    story: [],
    act: [],
    scene: [],
    beat: [],
    character: [],
    location: [],
  };
  return {
    ...document,
    entityAttributeDefinitions: {
      ...current,
      character: definitions,
    },
  };
}

function withLocationDefinitions(
  document: StoryGraphDocument,
  definitions: EntityAttributeDefinition[],
): StoryGraphDocument {
  const current = document.entityAttributeDefinitions ?? {
    story: [],
    act: [],
    scene: [],
    beat: [],
    character: [],
    location: [],
  };
  return {
    ...document,
    entityAttributeDefinitions: {
      ...current,
      location: definitions,
    },
  };
}

export function addCharacterAttributeDefinition(
  document: StoryGraphDocument,
  definition: EntityAttributeDefinition,
): StoryGraphDocument {
  const current = (document.entityAttributeDefinitions?.character ??
    []) as EntityAttributeDefinition[];
  return withCharacterDefinitions(document, [...current, definition]);
}

export function updateCharacterAttributeDefinition(
  document: StoryGraphDocument,
  machineName: string,
  patch: Partial<Pick<EntityAttributeDefinition, "label" | "valueType" | "machineName">>,
): StoryGraphDocument {
  const current = (document.entityAttributeDefinitions?.character ??
    []) as EntityAttributeDefinition[];
  return withCharacterDefinitions(
    document,
    current.map((item) =>
      item.machineName === machineName ? { ...item, ...patch } : item,
    ),
  );
}

export function updateCharacterAttributeDefinitionWithTypeChange(
  document: StoryGraphDocument,
  machineName: string,
  patch: Partial<Pick<EntityAttributeDefinition, "label" | "valueType" | "machineName">>,
): StoryGraphDocument {
  const current = (document.entityAttributeDefinitions?.character ??
    []) as EntityAttributeDefinition[];
  const existing = current.find((item) => item.machineName === machineName);
  if (patch.valueType && existing && patch.valueType !== existing.valueType) {
    const withType = changeAttributeDefinitionValueType(
      document as unknown as StoryDocument,
      "character",
      machineName,
      patch.valueType,
    );
    return updateCharacterAttributeDefinition(
      withType as unknown as StoryGraphDocument,
      machineName,
      {
      label: patch.label,
      valueType: patch.valueType,
    });
  }
  return updateCharacterAttributeDefinition(document, machineName, patch);
}

export function removeCharacterAttributeDefinition(
  document: StoryGraphDocument,
  machineName: string,
): StoryGraphDocument {
  const current = (document.entityAttributeDefinitions?.character ??
    []) as EntityAttributeDefinition[];
  let next = withCharacterDefinitions(
    document,
    current.filter((item) => item.machineName !== machineName),
  );
  const characters = next.libraries.characters ?? [];
  next = {
    ...next,
    libraries: {
      ...next.libraries,
      characters: characters.map((character) => {
        const values = character.attributeValues;
        if (!values || !Object.prototype.hasOwnProperty.call(values, machineName)) {
          return character;
        }
        const { [machineName]: _removed, ...rest } = values;
        return {
          ...character,
          attributeValues: Object.keys(rest).length > 0 ? rest : undefined,
        };
      }),
    },
  };
  return next;
}

export function setCharacterAttributeValue(
  document: StoryGraphDocument,
  characterId: string,
  machineName: string,
  value: string | number | boolean | undefined,
): StoryGraphDocument {
  const characters = document.libraries.characters ?? [];
  if (!characters.some((character) => character.id === characterId)) {
    return document;
  }
  return {
    ...document,
    libraries: {
      ...document.libraries,
      characters: characters.map((character) => {
        if (character.id !== characterId) {
          return character;
        }
        const prior = { ...(character.attributeValues ?? {}) };
        if (value === undefined) {
          delete prior[machineName];
        } else {
          prior[machineName] = value;
        }
        return {
          ...character,
          attributeValues: Object.keys(prior).length > 0 ? prior : undefined,
        };
      }),
    },
  };
}

export function addLocationAttributeDefinition(
  document: StoryGraphDocument,
  definition: EntityAttributeDefinition,
): StoryGraphDocument {
  const current = (document.entityAttributeDefinitions?.location ??
    []) as EntityAttributeDefinition[];
  return withLocationDefinitions(document, [...current, definition]);
}

export function updateLocationAttributeDefinition(
  document: StoryGraphDocument,
  machineName: string,
  patch: Partial<Pick<EntityAttributeDefinition, "label" | "valueType" | "machineName">>,
): StoryGraphDocument {
  const current = (document.entityAttributeDefinitions?.location ??
    []) as EntityAttributeDefinition[];
  return withLocationDefinitions(
    document,
    current.map((item) =>
      item.machineName === machineName ? { ...item, ...patch } : item,
    ),
  );
}

export function updateLocationAttributeDefinitionWithTypeChange(
  document: StoryGraphDocument,
  machineName: string,
  patch: Partial<Pick<EntityAttributeDefinition, "label" | "valueType" | "machineName">>,
): StoryGraphDocument {
  const current = (document.entityAttributeDefinitions?.location ??
    []) as EntityAttributeDefinition[];
  const existing = current.find((item) => item.machineName === machineName);
  if (patch.valueType && existing && patch.valueType !== existing.valueType) {
    const withType = changeAttributeDefinitionValueType(
      document as unknown as StoryDocument,
      "location",
      machineName,
      patch.valueType,
    );
    return updateLocationAttributeDefinition(
      withType as unknown as StoryGraphDocument,
      machineName,
      {
        label: patch.label,
        valueType: patch.valueType,
      },
    );
  }
  return updateLocationAttributeDefinition(document, machineName, patch);
}

export function removeLocationAttributeDefinition(
  document: StoryGraphDocument,
  machineName: string,
): StoryGraphDocument {
  const current = (document.entityAttributeDefinitions?.location ??
    []) as EntityAttributeDefinition[];
  let next = withLocationDefinitions(
    document,
    current.filter((item) => item.machineName !== machineName),
  );
  const sets = next.libraries.sets ?? [];
  next = {
    ...next,
    libraries: {
      ...next.libraries,
      sets: sets.map((set) => ({
        ...set,
        locations: (set.locations ?? []).map((location) => {
          const values = location.attributeValues;
          if (!values || !Object.prototype.hasOwnProperty.call(values, machineName)) {
            return location;
          }
          const { [machineName]: _removed, ...rest } = values;
          return {
            ...location,
            attributeValues: Object.keys(rest).length > 0 ? rest : undefined,
          };
        }),
      })),
    },
  };
  return next;
}

export function setLocationAttributeValue(
  document: StoryGraphDocument,
  setId: string,
  locationId: string,
  machineName: string,
  value: string | number | boolean | undefined,
): StoryGraphDocument {
  const sets = document.libraries.sets ?? [];
  const setIndex = sets.findIndex((set) => set.id === setId);
  if (setIndex < 0) {
    return document;
  }
  const locations = sets[setIndex]!.locations ?? [];
  if (!locations.some((location) => location.id === locationId)) {
    return document;
  }
  const nextSets = [...sets];
  nextSets[setIndex] = {
    ...sets[setIndex]!,
    locations: locations.map((location) => {
      if (location.id !== locationId) {
        return location;
      }
      const prior = { ...(location.attributeValues ?? {}) };
      if (value === undefined) {
        delete prior[machineName];
      } else {
        prior[machineName] = value;
      }
      return {
        ...location,
        attributeValues: Object.keys(prior).length > 0 ? prior : undefined,
      };
    }),
  };
  return {
    ...document,
    libraries: {
      ...document.libraries,
      sets: nextSets,
    },
  };
}

export function setCharacterMachineId(
  document: StoryGraphDocument,
  characterId: string,
  id: string,
  idOverride: boolean,
): StoryGraphDocument {
  const characters = document.libraries.characters ?? [];
  const character = characters.find((item) => item.id === characterId);
  if (!character) {
    return document;
  }

  if (characterId === id) {
    return {
      ...document,
      libraries: {
        ...document.libraries,
        characters: characters.map((item) =>
          item.id === characterId ? { ...item, identity: { idOverride } } : item,
        ),
      },
    };
  }

  if (characters.some((item) => item.id === id)) {
    return {
      ...document,
      libraries: {
        ...document.libraries,
        characters: characters.map((item) =>
          item.id === characterId ? { ...item, identity: { idOverride } } : item,
        ),
      },
    };
  }

  const renamed = renameCharacterId(
    document as unknown as StoryDocument,
    characterId,
    id,
  ) as StoryGraphDocument;

  return {
    ...renamed,
    libraries: {
      ...renamed.libraries,
      characters: (renamed.libraries.characters ?? []).map((item) =>
        item.id === id ? { ...item, identity: { idOverride } } : item,
      ),
    },
  };
}

export function resetCharacterIdFromName(
  document: StoryGraphDocument,
  characterId: string,
): StoryGraphDocument {
  const characters = document.libraries.characters ?? [];
  const character = characters.find((item) => item.id === characterId);
  if (!character) {
    return document;
  }
  const label = character.name?.trim() || character.title?.trim() || "";
  const slug = snakeCaseFromLabel(label);
  if (!slug.length) {
    return {
      ...document,
      libraries: {
        ...document.libraries,
        characters: characters.map((item) =>
          item.id === characterId ? { ...item, identity: { idOverride: false } } : item,
        ),
      },
    };
  }
  return setCharacterMachineId(document, characterId, slug, false);
}

export function createCharacterAndAttach(
  document: StoryGraphDocument,
  sceneId: string,
  input: CreateCharacterAndAttachInput,
): StoryGraphDocument {
  const scene = document.scenes.find((item) => item.id === sceneId);
  if (!scene) {
    return document;
  }

  const characterId = input.id.trim();
  const name = input.name.trim();
  if (!characterId.length || !ENTITY_ID_PATTERN.test(characterId)) {
    return document;
  }

  const libraryCharacters = document.libraries.characters ?? [];
  if (libraryCharacters.some((character) => character.id === characterId)) {
    return document;
  }

  const newCharacter: StoryCharacterRecord = {
    id: characterId,
    name,
    identity: { idOverride: input.idOverride ?? false },
  };

  const attached = [...(scene.attachedCharacterIds ?? [])];
  if (!attached.includes(characterId)) {
    attached.push(characterId);
  }

  const nextScene = {
    ...scene,
    attachedCharacterIds: attached,
  };

  return {
    ...document,
    libraries: {
      ...document.libraries,
      characters: [...libraryCharacters, newCharacter],
    },
    scenes: document.scenes.map((item) => (item.id === sceneId ? nextScene : item)),
  };
}

function updateLiveSetBeatBody(
  document: StoryGraphDocument,
  beatId: string,
  updateListeners: (listeners: LiveSetListener[]) => LiveSetListener[],
): StoryGraphDocument {
  const beat = beatById(document, beatId);
  if (!beat || beat.kind !== "liveSet") {
    return document;
  }
  const { listeners } = readLiveSetBody(beat);
  return {
    ...document,
    beats: document.beats.map((item) =>
      item.id === beatId
        ? {
            ...item,
            body: {
              ...(typeof item.body === "object" && item.body ? item.body : {}),
              listeners: updateListeners(listeners),
            },
          }
        : item,
    ),
  };
}

export function addLiveSetListener(
  document: StoryGraphDocument,
  liveSetBeatId: string,
  options: { createId?: () => string } = {},
): { document: StoryGraphDocument; listenerId: string } {
  const createId = options.createId ?? generateClientId;
  const listenerId = createId();
  const listener = createDefaultBeatEnteredListener({
    listenerId,
    liveSetBeatId,
  });
  const next = updateLiveSetBeatBody(document, liveSetBeatId, (listeners) => [
    ...listeners,
    listener,
  ]);
  return { document: next, listenerId };
}

export function addLiveSetListenerFromHearableEvent(
  document: StoryGraphDocument,
  liveSetBeatId: string,
  eventCode: string,
  options: { createId?: () => string; filterBeatId?: string } = {},
): { document: StoryGraphDocument; listenerId: string } {
  const createId = options.createId ?? generateClientId;
  const listenerId = createId();
  const listener = createListenerFromHearableEvent({
    listenerId,
    liveSetBeatId,
    eventCode,
    filterBeatId: options.filterBeatId,
  });
  const next = updateLiveSetBeatBody(document, liveSetBeatId, (listeners) => [
    ...listeners,
    listener,
  ]);
  return { document: next, listenerId };
}

export function updateLiveSetListener(
  document: StoryGraphDocument,
  liveSetBeatId: string,
  listenerId: string,
  patch: Partial<Pick<LiveSetListener, "on" | "when">>,
): StoryGraphDocument {
  return updateLiveSetBeatBody(document, liveSetBeatId, (listeners) =>
    listeners.map((listener) =>
      listener.id === listenerId ? { ...listener, ...patch } : listener,
    ),
  );
}

function mergeListenerActionGraph(
  listenerId: string,
  options: {
    followEdgeId?: string;
    applyEffects?: StoryEffect[];
    stateCondition?: ListenerStateCondition | null;
  },
): LiveSetListener["graph"] {
  const eventNodeId = `${listenerId}_event`;
  const nodes: NonNullable<LiveSetListener["graph"]>["nodes"] = [
    { id: eventNodeId, type: "event" },
  ];
  const edges: NonNullable<LiveSetListener["graph"]>["edges"] = [];
  let chainSource = eventNodeId;

  if (options.stateCondition) {
    const condNodeId = `${listenerId}_condition`;
    nodes.push({
      id: condNodeId,
      type: "stateCondition",
      condition: options.stateCondition,
    });
    edges.push({
      id: `${listenerId}_edge_evt_cond`,
      source: eventNodeId,
      target: condNodeId,
    });
    chainSource = condNodeId;
  }

  if (options.followEdgeId) {
    const followNodeId = `${listenerId}_follow`;
    nodes.push({
      id: followNodeId,
      type: "followPath",
      edgeId: options.followEdgeId,
    });
    edges.push({
      id: `${listenerId}_edge_chain_follow`,
      source: chainSource,
      target: followNodeId,
    });
  }

  if (options.applyEffects && options.applyEffects.length > 0) {
    const applyNodeId = `${listenerId}_apply`;
    nodes.push({
      id: applyNodeId,
      type: "applyEffects",
      effects: options.applyEffects,
    });
    edges.push({
      id: `${listenerId}_edge_chain_apply`,
      source: chainSource,
      target: applyNodeId,
    });
  }

  return { nodes, edges };
}

function listenerGraphPatchOptions(listener: LiveSetListener): {
  followEdgeId?: string;
  applyEffects?: StoryEffect[];
  stateCondition?: ListenerStateCondition | null;
} {
  return {
    followEdgeId: readListenerFollowPathEdgeId(listener) ?? undefined,
    applyEffects: readListenerApplyEffects(listener),
    stateCondition: readListenerStateCondition(listener),
  };
}

export function setLiveSetListenerFollowPath(
  document: StoryGraphDocument,
  liveSetBeatId: string,
  listenerId: string,
  edgeId: string,
): StoryGraphDocument {
  return updateLiveSetBeatBody(document, liveSetBeatId, (listeners) =>
    listeners.map((listener) => {
      if (listener.id !== listenerId) {
        return listener;
      }
      return {
        ...listener,
        graph: mergeListenerActionGraph(listenerId, {
          ...listenerGraphPatchOptions(listener),
          followEdgeId: edgeId,
        }),
      };
    }),
  );
}

export function removeLiveSetListenerApplyEffects(
  document: StoryGraphDocument,
  liveSetBeatId: string,
  listenerId: string,
): StoryGraphDocument {
  return updateLiveSetBeatBody(document, liveSetBeatId, (listeners) =>
    listeners.map((listener) => {
      if (listener.id !== listenerId) {
        return listener;
      }
      return {
        ...listener,
        graph: stripListenerGraphToFollowPathOnly(listener.graph),
      };
    }),
  );
}

export function setLiveSetListenerStateCondition(
  document: StoryGraphDocument,
  liveSetBeatId: string,
  listenerId: string,
  stateCondition: ListenerStateCondition | null,
): StoryGraphDocument {
  return updateLiveSetBeatBody(document, liveSetBeatId, (listeners) =>
    listeners.map((listener) => {
      if (listener.id !== listenerId) {
        return listener;
      }
      const followEdgeId = readListenerFollowPathEdgeId(listener) ?? undefined;
      return {
        ...listener,
        stateCondition: stateCondition ?? undefined,
        graph: mergeListenerActionGraph(listenerId, {
          followEdgeId,
          applyEffects: readListenerApplyEffects(listener),
          stateCondition,
        }),
      };
    }),
  );
}

export function removeLiveSetListener(
  document: StoryGraphDocument,
  liveSetBeatId: string,
  listenerId: string,
): StoryGraphDocument {
  return updateLiveSetBeatBody(document, liveSetBeatId, (listeners) =>
    listeners.filter((listener) => listener.id !== listenerId),
  );
}

export function reorderLiveSetListeners(
  document: StoryGraphDocument,
  liveSetBeatId: string,
  fromIndex: number,
  toIndex: number,
): StoryGraphDocument {
  return updateLiveSetBeatBody(document, liveSetBeatId, (listeners) => {
    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= listeners.length ||
      toIndex >= listeners.length ||
      fromIndex === toIndex
    ) {
      return listeners;
    }
    const next = [...listeners];
    const [item] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, item!);
    return next;
  });
}

export function moveLiveSetListener(
  document: StoryGraphDocument,
  liveSetBeatId: string,
  fromIndex: number,
  direction: "up" | "down",
): StoryGraphDocument {
  const toIndex = direction === "up" ? fromIndex - 1 : fromIndex + 1;
  return reorderLiveSetListeners(document, liveSetBeatId, fromIndex, toIndex);
}

export function listOutgoingPathsFromBeat(
  document: StoryGraphDocument,
  fromBeatId: string,
): StoryGraphDocument["edges"]["beat"] {
  return document.edges.beat.filter((edge) => edge.fromBeatId === fromBeatId);
}

function updateSceneRulesList(
  document: StoryGraphDocument,
  sceneId: string,
  updateListeners: (listeners: LiveSetListener[]) => LiveSetListener[],
): StoryGraphDocument {
  return {
    ...document,
    scenes: document.scenes.map((scene) => {
      if (scene.id !== sceneId) {
        return scene;
      }
      const listeners = readSceneRules(scene);
      const nextListeners = updateListeners(listeners);
      if (nextListeners === listeners) {
        return scene;
      }
      return { ...scene, sceneRules: nextListeners };
    }),
  };
}

export function addSceneRuleListener(
  document: StoryGraphDocument,
  sceneId: string,
  options: { createId?: () => string; defaultBeatId?: string } = {},
): { document: StoryGraphDocument; listenerId: string } {
  const createId = options.createId ?? generateClientId;
  const listenerId = createId();
  const scene = document.scenes.find((item) => item.id === sceneId);
  const defaultBeatId = options.defaultBeatId ?? scene?.entryBeatId ?? "";
  const listener = createDefaultBeatEnteredListener({
    listenerId,
    liveSetBeatId: defaultBeatId,
  });
  const next = updateSceneRulesList(document, sceneId, (listeners) => [...listeners, listener]);
  return { document: next, listenerId };
}

export function addSceneRuleListenerFromHearableEvent(
  document: StoryGraphDocument,
  sceneId: string,
  eventCode: string,
  options: { createId?: () => string; filterBeatId?: string } = {},
): { document: StoryGraphDocument; listenerId: string } {
  const createId = options.createId ?? generateClientId;
  const listenerId = createId();
  const scene = document.scenes.find((item) => item.id === sceneId);
  const defaultBeatId = scene?.entryBeatId ?? "";
  const listener = createListenerFromHearableEvent({
    listenerId,
    liveSetBeatId: defaultBeatId,
    eventCode,
    filterBeatId: options.filterBeatId,
  });
  const next = updateSceneRulesList(document, sceneId, (listeners) => [...listeners, listener]);
  return { document: next, listenerId };
}

export function updateSceneRuleListener(
  document: StoryGraphDocument,
  sceneId: string,
  listenerId: string,
  patch: Partial<Pick<LiveSetListener, "on" | "when">>,
): StoryGraphDocument {
  return updateSceneRulesList(document, sceneId, (listeners) =>
    listeners.map((listener) =>
      listener.id === listenerId ? { ...listener, ...patch } : listener,
    ),
  );
}

export function setSceneRuleApplyEffects(
  document: StoryGraphDocument,
  sceneId: string,
  listenerId: string,
  effects: StoryEffect[],
): StoryGraphDocument {
  return updateSceneRulesList(document, sceneId, (listeners) =>
    listeners.map((listener) => {
      if (listener.id !== listenerId) {
        return listener;
      }
      return {
        ...listener,
        graph: mergeListenerActionGraph(listenerId, {
          ...listenerGraphPatchOptions(listener),
          applyEffects: effects,
          followEdgeId: undefined,
        }),
      };
    }),
  );
}

export function setSceneRuleStateCondition(
  document: StoryGraphDocument,
  sceneId: string,
  listenerId: string,
  stateCondition: ListenerStateCondition | null,
): StoryGraphDocument {
  return updateSceneRulesList(document, sceneId, (listeners) =>
    listeners.map((listener) => {
      if (listener.id !== listenerId) {
        return listener;
      }
      return {
        ...listener,
        stateCondition: stateCondition ?? undefined,
        graph: mergeListenerActionGraph(listenerId, {
          applyEffects: readListenerApplyEffects(listener),
          stateCondition,
          followEdgeId: undefined,
        }),
      };
    }),
  );
}

export function removeSceneRuleListener(
  document: StoryGraphDocument,
  sceneId: string,
  listenerId: string,
): StoryGraphDocument {
  return updateSceneRulesList(document, sceneId, (listeners) =>
    listeners.filter((listener) => listener.id !== listenerId),
  );
}

export function reorderSceneRuleListeners(
  document: StoryGraphDocument,
  sceneId: string,
  fromIndex: number,
  toIndex: number,
): StoryGraphDocument {
  return updateSceneRulesList(document, sceneId, (listeners) => {
    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= listeners.length ||
      toIndex >= listeners.length ||
      fromIndex === toIndex
    ) {
      return listeners;
    }
    const next = [...listeners];
    const [item] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, item!);
    return next;
  });
}

function updateBeatListenersList(
  document: StoryGraphDocument,
  beatId: string,
  updateListeners: (listeners: LiveSetListener[]) => LiveSetListener[],
): StoryGraphDocument {
  return {
    ...document,
    beats: document.beats.map((beat) => {
      if (beat.id !== beatId) {
        return beat;
      }
      const listeners = readBeatListeners(beat);
      const nextListeners = updateListeners(listeners);
      if (nextListeners === listeners) {
        return beat;
      }
      return { ...beat, beatListeners: nextListeners };
    }),
  };
}

export function addBeatListener(
  document: StoryGraphDocument,
  beatId: string,
  options: { createId?: () => string } = {},
): { document: StoryGraphDocument; listenerId: string } {
  const createId = options.createId ?? generateClientId;
  const listenerId = createId();
  const listener = createDefaultBeatEnteredListener({
    listenerId,
    liveSetBeatId: beatId,
  });
  const next = updateBeatListenersList(document, beatId, (listeners) => [...listeners, listener]);
  return { document: next, listenerId };
}

export function addBeatListenerFromHearableEvent(
  document: StoryGraphDocument,
  beatId: string,
  eventCode: string,
  options: { createId?: () => string; filterBeatId?: string } = {},
): { document: StoryGraphDocument; listenerId: string } {
  const createId = options.createId ?? generateClientId;
  const listenerId = createId();
  const listener = createListenerFromHearableEvent({
    listenerId,
    liveSetBeatId: beatId,
    eventCode,
    filterBeatId: options.filterBeatId ?? beatId,
  });
  const next = updateBeatListenersList(document, beatId, (listeners) => [...listeners, listener]);
  return { document: next, listenerId };
}

export function updateBeatListener(
  document: StoryGraphDocument,
  beatId: string,
  listenerId: string,
  patch: Partial<Pick<LiveSetListener, "on" | "when">>,
): StoryGraphDocument {
  return updateBeatListenersList(document, beatId, (listeners) =>
    listeners.map((listener) =>
      listener.id === listenerId ? { ...listener, ...patch } : listener,
    ),
  );
}

export function setBeatListenerApplyEffects(
  document: StoryGraphDocument,
  beatId: string,
  listenerId: string,
  effects: StoryEffect[],
): StoryGraphDocument {
  return updateBeatListenersList(document, beatId, (listeners) =>
    listeners.map((listener) => {
      if (listener.id !== listenerId) {
        return listener;
      }
      return {
        ...listener,
        graph: mergeListenerActionGraph(listenerId, {
          ...listenerGraphPatchOptions(listener),
          applyEffects: effects,
          followEdgeId: undefined,
        }),
      };
    }),
  );
}

export function setBeatListenerStateCondition(
  document: StoryGraphDocument,
  beatId: string,
  listenerId: string,
  stateCondition: ListenerStateCondition | null,
): StoryGraphDocument {
  return updateBeatListenersList(document, beatId, (listeners) =>
    listeners.map((listener) => {
      if (listener.id !== listenerId) {
        return listener;
      }
      return {
        ...listener,
        stateCondition: stateCondition ?? undefined,
        graph: mergeListenerActionGraph(listenerId, {
          applyEffects: readListenerApplyEffects(listener),
          stateCondition,
          followEdgeId: undefined,
        }),
      };
    }),
  );
}

export function removeBeatListener(
  document: StoryGraphDocument,
  beatId: string,
  listenerId: string,
): StoryGraphDocument {
  return updateBeatListenersList(document, beatId, (listeners) =>
    listeners.filter((listener) => listener.id !== listenerId),
  );
}

export function reorderBeatListeners(
  document: StoryGraphDocument,
  beatId: string,
  fromIndex: number,
  toIndex: number,
): StoryGraphDocument {
  return updateBeatListenersList(document, beatId, (listeners) => {
    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= listeners.length ||
      toIndex >= listeners.length ||
      fromIndex === toIndex
    ) {
      return listeners;
    }
    const next = [...listeners];
    const [item] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, item!);
    return next;
  });
}