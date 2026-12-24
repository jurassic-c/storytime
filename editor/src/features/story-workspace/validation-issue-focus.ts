import { readLiveSetBody, readListenerFollowPathEdgeId } from "@storytime/schema";

import type { StoryGraphDocument } from "./story-document-types.js";
import type { ValidationIssueView } from "./validation-drawer.js";

export type ValidationBeatCenterField = "move-steps" | "timer-duration";

export type ValidationFocusTarget = {
  sceneId: string;
  beatId?: string;
  edgeId?: string;
  setId?: string;
  characterId?: string;
  locationId?: string;
};

export type ValidationFocusKind =
  | "beat"
  | "beat-editor"
  | "scene-characters"
  | "scene-sets"
  | "location-editor";

const CONNECTION_EDIT_VALIDATION_CODES = new Set([
  "AMBIGUOUS_BEAT_TRAVERSAL",
  "AMBIGUOUS_GATE_OVERLAP",
]);

export function validationIssueOpensConnectionEdit(
  issue: Pick<ValidationIssueView, "code" | "edgeId">,
): boolean {
  return (
    CONNECTION_EDIT_VALIDATION_CODES.has(issue.code) &&
    typeof issue.edgeId === "string" &&
    issue.edgeId.length > 0
  );
}

const BEAT_EDITOR_VALIDATION_CODES = new Set([
  "DANGLING_LISTENER_FOLLOW_PATH",
  "DANGLING_LISTENER_BEAT_FILTER",
  "LIVE_SET_MULTI_FOLLOW_CONFLICT",
  "FOLLOW_PATH_ON_BEAT_LISTENER",
  "APPLY_EFFECTS_ON_LIVE_SET",
  "INVALID_RELATIVE_EFFECT_TARGET",
  "INCOMPLETE_MOVE_BODY",
  "TIMER_INVALID_DURATION",
  "DIALOG_REQUIRES_CONVERTED_STORY",
  "DIALOG_BODY_INVALID",
  "DUPLICATE_DIALOG_NODE_ID",
  "EMPTY_DIALOG_BEAT",
  "EMPTY_DIALOG_LINE_TEXT",
  "DIALOG_PATH_KIND_MISMATCH",
  "MISSING_PATH_TARGET",
]);

export type ValidationBeatEditorFocus = {
  beatId: string;
  listenerId?: string;
  followPathEdgeId?: string;
  dialogNodeId?: string;
  optionEdgeId?: string;
  centerField?: ValidationBeatCenterField;
  /** Bumped per validation-drawer click so re-clicking the same issue refocuses. */
  token?: number;
};

let validationFocusTokenCounter = 0;

/** Stamp a fresh token on a resolved focus (call once per drawer click). */
export function withValidationFocusToken(
  focus: ValidationBeatEditorFocus,
): ValidationBeatEditorFocus {
  validationFocusTokenCounter += 1;
  return { ...focus, token: validationFocusTokenCounter };
}

export type ValidationBeatEditorFocusState = ValidationBeatEditorFocus;

const LOCATION_LIBRARY_ISSUE_CODES = new Set([
  "DUPLICATE_LOCATION_ID",
  "DUPLICATE_LOCATION_ID_ACROSS_SETS",
  "INVALID_ENTITY_ID",
]);

const SCENE_CHARACTER_VALIDATION_CODES = new Set([
  "SCENE_UNKNOWN_CHARACTER_ID",
  "SLOT_WITHOUT_PRESENCE",
  "DANGLING_LOCATION_ON_SET",
  "DANGLING_SET_ON_SCENE",
  "DANGLING_MOVE_TARGET",
  "CHANGE_ACTIVE_SET_DANGLING_SET",
]);

export type PlayStartValidationFocus = {
  setId: string;
  characterId: string;
};

export function findSceneIdForAttachedSet(
  document: StoryGraphDocument,
  setId: string,
): string | undefined {
  const attached = document.scenes.find((scene) =>
    (scene.attachedSetIds ?? []).includes(setId),
  );
  return attached?.id ?? document.scenes[0]?.id ?? document.entry.sceneId;
}

export function validationIssueUsesBeatEditor(
  issue: Pick<ValidationIssueView, "code" | "path">,
): boolean {
  if (issue.code === "INVALID_RELATIVE_EFFECT_TARGET") {
    return issue.path?.includes("/beatListeners/") ?? false;
  }
  if (issue.code === "DUPLICATE_LISTENER_ID") {
    return (
      (issue.path?.includes("/beatListeners/") ?? false) ||
      (issue.path?.includes("/body/listeners/") ?? false)
    );
  }
  return BEAT_EDITOR_VALIDATION_CODES.has(issue.code);
}

export function resolveValidationBeatEditorFocus(
  document: StoryGraphDocument,
  issue: ValidationIssueView,
): ValidationBeatEditorFocus | null {
  if (!validationIssueUsesBeatEditor(issue) || !issue.beatId) {
    return null;
  }
  const beat = document.beats.find((item) => item.id === issue.beatId);
  if (!beat) {
    return null;
  }

  if (issue.code === "INCOMPLETE_MOVE_BODY") {
    return { beatId: beat.id, centerField: "move-steps" };
  }
  if (issue.code === "TIMER_INVALID_DURATION") {
    return { beatId: beat.id, centerField: "timer-duration" };
  }
  if (issue.code === "EMPTY_DIALOG_LINE_TEXT" || issue.code === "DUPLICATE_DIALOG_NODE_ID") {
    const nodeMatch = issue.path?.match(/\/nodes\/([^/]+)/);
    return {
      beatId: beat.id,
      dialogNodeId: nodeMatch?.[1],
    };
  }
  if (
    issue.code === "DIALOG_BODY_INVALID" ||
    issue.code === "EMPTY_DIALOG_BEAT" ||
    issue.code === "DIALOG_REQUIRES_CONVERTED_STORY"
  ) {
    return { beatId: beat.id };
  }
  if (issue.code === "DIALOG_PATH_KIND_MISMATCH" && issue.edgeId) {
    return { beatId: beat.id, optionEdgeId: issue.edgeId };
  }
  if (issue.code === "MISSING_PATH_TARGET" && beat.kind === "dialog" && issue.edgeId) {
    return { beatId: beat.id, optionEdgeId: issue.edgeId };
  }
  if (issue.code === "DANGLING_LISTENER_FOLLOW_PATH") {
    const listenerId = listenerIdFromValidationPath(issue.path);
    const liveSetBeat = beat.kind === "liveSet" ? readLiveSetBody(beat) : null;
    const listener =
      listenerId != null
        ? liveSetBeat?.listeners.find((item) => item.id === listenerId)
        : liveSetBeat?.listeners.find(
            (item) => readListenerFollowPathEdgeId(item) === issue.edgeId,
          );
    return {
      beatId: beat.id,
      listenerId: listener?.id,
      followPathEdgeId: issue.edgeId,
    };
  }
  if (
    issue.code === "DANGLING_LISTENER_BEAT_FILTER" ||
    issue.code === "LIVE_SET_MULTI_FOLLOW_CONFLICT"
  ) {
    return { beatId: beat.id };
  }
  const listenerId = listenerIdFromValidationPath(issue.path);
  if (
    listenerId &&
    (issue.code === "FOLLOW_PATH_ON_BEAT_LISTENER" ||
      issue.code === "APPLY_EFFECTS_ON_LIVE_SET" ||
      issue.code === "DUPLICATE_LISTENER_ID" ||
      (issue.code === "INVALID_RELATIVE_EFFECT_TARGET" &&
        issue.path?.includes("/beatListeners/")))
  ) {
    return { beatId: beat.id, listenerId };
  }
  return { beatId: beat.id };
}

function listenerIdFromValidationPath(path: string | undefined): string | undefined {
  if (!path) {
    return undefined;
  }
  const liveSetMatch = /^beats\/[^/]+\/body\/listeners\/([^/]+)/.exec(path);
  if (liveSetMatch?.[1]) {
    return liveSetMatch[1];
  }
  const sceneRuleMatch = /^scenes\/[^/]+\/sceneRules\/([^/]+)/.exec(path);
  if (sceneRuleMatch?.[1]) {
    return sceneRuleMatch[1];
  }
  const beatListenerMatch = /^beats\/[^/]+\/beatListeners\/([^/]+)/.exec(path);
  return beatListenerMatch?.[1];
}

const SCENE_RULES_VALIDATION_CODES = new Set([
  "FOLLOW_PATH_ON_SCENE_RULE",
  "INVALID_RELATIVE_EFFECT_TARGET",
]);

export type ValidationSceneRulesFocus = {
  sceneId: string;
  listenerId: string;
};

export function validationIssueUsesSceneRulesEditor(
  issue: Pick<ValidationIssueView, "code" | "path">,
): boolean {
  if (issue.code === "DUPLICATE_LISTENER_ID") {
    return issue.path?.includes("/sceneRules/") ?? false;
  }
  if (!SCENE_RULES_VALIDATION_CODES.has(issue.code)) {
    return false;
  }
  return issue.path?.includes("/sceneRules/") ?? false;
}

export function resolveValidationSceneRulesFocus(
  issue: ValidationIssueView,
): ValidationSceneRulesFocus | null {
  if (!validationIssueUsesSceneRulesEditor(issue)) {
    return null;
  }
  const listenerId = listenerIdFromValidationPath(issue.path);
  if (!listenerId || !issue.sceneId) {
    return null;
  }
  return { sceneId: issue.sceneId, listenerId };
}

export function resolveValidationFocusKind(
  issue: ValidationIssueView,
): ValidationFocusKind {
  if (validationIssueUsesBeatEditor(issue) && issue.beatId) {
    return "beat-editor";
  }
  if (
    LOCATION_LIBRARY_ISSUE_CODES.has(issue.code) &&
    issue.setId &&
    issue.locationId
  ) {
    return "location-editor";
  }
  if (issue.beatId) {
    return "beat";
  }
  if (
    issue.code === "EMPTY_ENTITY_NAME" &&
    issue.setId &&
    issue.locationId
  ) {
    return "location-editor";
  }
  if (sceneValidationAccordionFocus(issue) === "characters") {
    return "scene-characters";
  }
  return "scene-sets";
}

export function playStartFocusFromIssue(
  issue: ValidationIssueView,
): PlayStartValidationFocus | undefined {
  if (!issue.setId || !issue.characterId) {
    return undefined;
  }
  if (!SCENE_CHARACTER_VALIDATION_CODES.has(issue.code)) {
    return undefined;
  }
  if (issue.beatId) {
    return undefined;
  }
  return { setId: issue.setId, characterId: issue.characterId };
}

/** Which stacked accordion to open for scene-only validation navigation (Sets default). */
export function sceneValidationAccordionFocus(
  issue: Pick<ValidationIssueView, "code">,
): "characters" | "sets" {
  if (SCENE_CHARACTER_VALIDATION_CODES.has(issue.code)) {
    return "characters";
  }
  return "sets";
}

export function resolveValidationFocus(
  document: StoryGraphDocument,
  issue: ValidationIssueView,
): ValidationFocusTarget | null {
  if (issue.beatId) {
    const beat = document.beats.find((item) => item.id === issue.beatId);
    if (beat) {
      return {
        beatId: beat.id,
        sceneId: beat.sceneId,
        edgeId: issue.edgeId,
        setId: issue.setId,
        characterId: issue.characterId,
        locationId: issue.locationId,
      };
    }
  }

  if (issue.edgeId) {
    const path = document.edges.beat.find((item) => item.id === issue.edgeId);
    if (path) {
      const beat = document.beats.find((item) => item.id === path.fromBeatId);
      if (beat) {
        return {
          beatId: beat.id,
          sceneId: beat.sceneId,
          edgeId: path.id,
          setId: issue.setId,
          characterId: issue.characterId,
          locationId: issue.locationId,
        };
      }
    }
  }

  let sceneId = issue.sceneId;

  if (sceneId) {
    const scene = document.scenes.find((item) => item.id === sceneId);
    if (!scene) {
      sceneId = undefined;
    }
  }

  if (!sceneId && issue.setId) {
    sceneId = findSceneIdForAttachedSet(document, issue.setId);
  }

  if (sceneId) {
    return {
      sceneId,
      beatId: issue.beatId,
      edgeId: issue.edgeId,
      setId: issue.setId,
      characterId: issue.characterId,
      locationId: issue.locationId,
    };
  }

  return null;
}