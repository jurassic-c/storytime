import {
  matchesLiveSetListenerEvent,
  readListenerFollowPathEdgeId,
  readListenerStateCondition,
  readLiveSetBody,
  type ListenerStateCondition,
  type LiveSetListener,
  type LiveSetListenerMatchContext,
  type StoryDocument,
} from "@storytime/schema";

import { beatDisplayName } from "./entity-display-name.js";
import type { ValidationIssue } from "./story-validation-service.js";

export const LIVE_SET_MULTI_FOLLOW_ENUMERATION_CAP = 500;

const SCENE_HEARABLE_EVENT_CODES = [
  "characterEnteredSetLocation",
  "characterEnteredSet",
  "characterLeftSet",
  "timer.completed",
  "beat.entered",
  "beat.ended",
] as const;

const HEARABLE_EVENT_LABELS: Record<string, string> = {
  characterEnteredSetLocation: "Character enters location",
  characterEnteredSet: "Character entered set",
  characterLeftSet: "Character left set",
  "timer.completed": "Timer finished",
  "beat.entered": "Beat enters",
  "beat.ended": "Beat ends",
};

type SceneContext = {
  sceneId: string;
  attachedCharacterIds: string[];
  attachedSetIds: string[];
  beatIds: string[];
  timerBeatIds: string[];
  locationsBySet: Map<string, string[]>;
};

type EnumerationSlot = {
  beatId?: string;
  timerBeatId?: string;
  attachmentId?: string;
  payload?: {
    character?: string;
    set?: string;
    location?: string;
  };
};

export function validateLiveSetMultiFollowConflicts(
  document: StoryDocument,
): ValidationIssue[] {
  const errors: ValidationIssue[] = [];
  const seen = new Set<string>();

  for (const scene of document.scenes) {
    const sceneContext = buildSceneContext(document, scene.id);
    const liveSetBeats = document.beats.filter(
      (beat) => beat.sceneId === scene.id && beat.kind === "liveSet",
    );
    for (let index = 0; index < liveSetBeats.length; index += 1) {
      for (let other = index + 1; other < liveSetBeats.length; other += 1) {
        const left = liveSetBeats[index]!;
        const right = liveSetBeats[other]!;
        for (const event of SCENE_HEARABLE_EVENT_CODES) {
          const conflict = detectConflictForPair(
            document,
            sceneContext,
            left.id,
            right.id,
            event,
          );
          if (!conflict) {
            continue;
          }
          const dedupeKey = [left.id, right.id, event].sort().join("|");
          if (seen.has(dedupeKey)) {
            continue;
          }
          seen.add(dedupeKey);
          const leftBeat = document.beats.find((beat) => beat.id === left.id);
          const rightBeat = document.beats.find((beat) => beat.id === right.id);
          const eventLabel = HEARABLE_EVENT_LABELS[event] ?? event;
          errors.push({
            code: "LIVE_SET_MULTI_FOLLOW_CONFLICT",
            beatId: left.id,
            relatedBeatId: right.id,
            message: conflict.conservative
              ? `Two Live Sets “${beatDisplayName(leftBeat ?? left)}” and “${beatDisplayName(rightBeat ?? right)}” could both follow a path on ${eventLabel}. Enumeration exceeded ${LIVE_SET_MULTI_FOLLOW_ENUMERATION_CAP} combinations — cannot prove disjoint. Add conditionals or change follow paths.`
              : `Two Live Sets would both follow a path on ${eventLabel}. Add conditionals or change follow paths.`,
          });
        }
      }
    }
  }

  return errors;
}

function buildSceneContext(document: StoryDocument, sceneId: string): SceneContext {
  const scene = document.scenes.find((item) => item.id === sceneId);
  const beatsInScene = document.beats.filter((beat) => beat.sceneId === sceneId);
  const locationsBySet = new Map<string, string[]>();
  for (const setId of scene?.attachedSetIds ?? []) {
    const setRecord = document.libraries.sets.find((item) => item.id === setId);
    const locationIds =
      setRecord?.locations?.map((location) => location.id).filter(Boolean) ?? [];
    locationsBySet.set(setId, locationIds);
  }
  return {
    sceneId,
    attachedCharacterIds: scene?.attachedCharacterIds ?? [],
    attachedSetIds: scene?.attachedSetIds ?? [],
    beatIds: beatsInScene.map((beat) => beat.id),
    timerBeatIds: beatsInScene.filter((beat) => beat.kind === "timer").map((beat) => beat.id),
    locationsBySet,
  };
}

function listenersWithFollowForEvent(
  document: StoryDocument,
  liveSetBeatId: string,
  event: string,
): LiveSetListener[] {
  const beat = document.beats.find((item) => item.id === liveSetBeatId);
  if (!beat || beat.kind !== "liveSet") {
    return [];
  }
  const { listeners } = readLiveSetBody(beat);
  return listeners.filter((listener) => {
    if (listener.on !== event) {
      return false;
    }
    return readListenerFollowPathEdgeId(listener) != null;
  });
}

function detectConflictForPair(
  document: StoryDocument,
  scene: SceneContext,
  leftLiveSetId: string,
  rightLiveSetId: string,
  event: string,
):
  | {
      conservative: boolean;
    }
  | undefined {
  const leftListeners = listenersWithFollowForEvent(document, leftLiveSetId, event);
  const rightListeners = listenersWithFollowForEvent(document, rightLiveSetId, event);
  if (leftListeners.length === 0 || rightListeners.length === 0) {
    return undefined;
  }
  for (const left of leftListeners) {
    for (const right of rightListeners) {
      const leftCondition = readListenerStateCondition(left);
      const rightCondition = readListenerStateCondition(right);
      if (!stateConditionsPossiblySimultaneous(leftCondition, rightCondition)) {
        continue;
      }
      const result = payloadsCouldMatchBoth(scene, event, left, right);
      if (result === "conflict") {
        return { conservative: false };
      }
      if (result === "conservative") {
        return { conservative: true };
      }
    }
  }
  return undefined;
}

function payloadsCouldMatchBoth(
  scene: SceneContext,
  event: string,
  left: LiveSetListener,
  right: LiveSetListener,
): "conflict" | "disjoint" | "conservative" {
  const domains = mergeListenerWhenDomains(scene, event, left.when ?? {}, right.when ?? {});
  let combinations = 1;
  for (const values of domains.values()) {
    combinations *= Math.max(values.length, 1);
    if (combinations > LIVE_SET_MULTI_FOLLOW_ENUMERATION_CAP) {
      return "conservative";
    }
  }

  for (const values of domains.values()) {
    if (values.length === 0) {
      return "disjoint";
    }
  }

  const iterators = [...domains.entries()];
  const slots: Record<string, string | undefined> = {};

  function walk(index: number): "conflict" | "disjoint" | "conservative" {
    if (index >= iterators.length) {
      const context = buildMatchContext(event, slots);
      const leftMatches = matchesLiveSetListenerEvent(left, event, context);
      const rightMatches = matchesLiveSetListenerEvent(right, event, context);
      return leftMatches && rightMatches ? "conflict" : "disjoint";
    }
    const [key, values] = iterators[index]!;
    for (const value of values) {
      slots[key] = value;
      const outcome = walk(index + 1);
      if (outcome !== "disjoint") {
        return outcome;
      }
    }
    return "disjoint";
  }

  return walk(0);
}

function mergeListenerWhenDomains(
  scene: SceneContext,
  event: string,
  leftWhen: NonNullable<LiveSetListener["when"]>,
  rightWhen: NonNullable<LiveSetListener["when"]>,
): Map<string, string[]> {
  const keys = new Set([
    "characterId",
    "setId",
    "locationId",
    "timerBeatId",
    "beatId",
  ] as const);
  const domains = new Map<string, string[]>();
  for (const key of keys) {
    const leftValue = leftWhen[key];
    const rightValue = rightWhen[key];
    if (leftValue != null && rightValue != null && leftValue !== rightValue) {
      domains.set(key, []);
      continue;
    }
    if (leftValue != null || rightValue != null) {
      domains.set(key, [String(leftValue ?? rightValue)]);
      continue;
    }
    domains.set(key, enumerateDomain(scene, event, key));
  }
  return domains;
}

function enumerateDomain(
  scene: SceneContext,
  event: string,
  key: keyof NonNullable<LiveSetListener["when"]>,
): string[] {
  if (key === "characterId") {
    return scene.attachedCharacterIds.length > 0 ? [...scene.attachedCharacterIds] : ["__any_character__"];
  }
  if (key === "setId") {
    return scene.attachedSetIds.length > 0 ? [...scene.attachedSetIds] : ["__any_set__"];
  }
  if (key === "locationId") {
    const locations = scene.attachedSetIds.flatMap(
      (setId) => scene.locationsBySet.get(setId) ?? [],
    );
    return locations.length > 0 ? locations : ["__any_location__"];
  }
  if (key === "beatId") {
    if (event === "beat.entered" || event === "beat.ended") {
      return scene.beatIds.length > 0 ? [...scene.beatIds] : ["__any_beat__"];
    }
    return [""];
  }
  if (key === "timerBeatId") {
    if (event === "timer.completed") {
      return scene.timerBeatIds.length > 0 ? [...scene.timerBeatIds] : ["__any_timer__"];
    }
    return [""];
  }
  return [""];
}

function buildMatchContext(
  event: string,
  slots: Record<string, string | undefined>,
): LiveSetListenerMatchContext {
  const context: LiveSetListenerMatchContext = {};
  if (slots.beatId && !slots.beatId.startsWith("__any_")) {
    context.beatId = slots.beatId;
  }
  if (slots.timerBeatId && !slots.timerBeatId.startsWith("__any_")) {
    context.timerBeatId = slots.timerBeatId;
  }
  const payload: NonNullable<LiveSetListenerMatchContext["payload"]> = {};
  if (slots.characterId && !slots.characterId.startsWith("__any_")) {
    payload.character = slots.characterId;
  }
  if (slots.setId && !slots.setId.startsWith("__any_")) {
    payload.set = slots.setId;
  }
  if (slots.locationId && !slots.locationId.startsWith("__any_")) {
    payload.location = slots.locationId;
  }
  if (Object.keys(payload).length > 0) {
    context.payload = payload;
  }
  return context;
}

function stateConditionsPossiblySimultaneous(
  left: ListenerStateCondition | null,
  right: ListenerStateCondition | null,
): boolean {
  if (!left || !right) {
    return true;
  }
  const leftEq = collectEqConstraints(left);
  const rightEq = collectEqConstraints(right);
  const leftNotEq = collectNotEqConstraints(left);
  const rightNotEq = collectNotEqConstraints(right);
  for (const [path, leftValue] of leftEq.entries()) {
    const rightValue = rightEq.get(path);
    if (rightValue !== undefined && !valuesEqual(leftValue, rightValue)) {
      return false;
    }
    for (const blocked of rightNotEq.get(path) ?? []) {
      if (valuesEqual(leftValue, blocked)) {
        return false;
      }
    }
  }
  for (const [path, leftValue] of leftEq.entries()) {
    for (const blocked of leftNotEq.get(path) ?? []) {
      if (valuesEqual(leftValue, blocked)) {
        return false;
      }
    }
    for (const blocked of rightNotEq.get(path) ?? []) {
      if (valuesEqual(leftValue, blocked)) {
        return false;
      }
    }
  }
  for (const [path, rightValue] of rightEq.entries()) {
    for (const blocked of rightNotEq.get(path) ?? []) {
      if (valuesEqual(rightValue, blocked)) {
        return false;
      }
    }
  }
  return true;
}

function valuesEqual(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function constraintPath(source: "flag" | "attribute", key: string): string {
  return `${source}:${key}`;
}

function collectEqConstraints(
  condition: ListenerStateCondition,
): Map<string, unknown> {
  const constraints = new Map<string, unknown>();
  visitCondition(condition, constraints, new Map());
  return constraints;
}

function collectNotEqConstraints(
  condition: ListenerStateCondition,
): Map<string, unknown[]> {
  const notEq = new Map<string, unknown[]>();
  visitCondition(condition, new Map(), notEq);
  return notEq;
}

function visitCondition(
  condition: ListenerStateCondition,
  eq: Map<string, unknown>,
  notEq: Map<string, unknown[]>,
): void {
  if (condition.op === "eq") {
    eq.set(constraintPath(condition.source, condition.key), condition.value);
    return;
  }
  if (condition.op === "not") {
    const path = constraintPath(condition.gate.source, condition.gate.key);
    const existing = notEq.get(path) ?? [];
    existing.push(condition.gate.value);
    notEq.set(path, existing);
    return;
  }
  for (const gate of condition.gates) {
    visitCondition(gate, eq, notEq);
  }
}