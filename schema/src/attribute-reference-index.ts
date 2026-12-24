import { isPathShaped, PATH_ROOT_KIND } from "./attribute-path-roots.js";
import {
  readLiveSetBody,
  readListenerApplyEffects,
  readListenerStateCondition,
  type ListenerStateCondition,
} from "./live-set-listeners.js";
import { readBeatListeners, readSceneRules } from "./story-listeners.js";
import type { GateExpression, StoryDocument, StoryEffect } from "./story-document.js";

export type AttributeReferenceIssue = {
  code: string;
  message: string;
  path?: string;
  beatId?: string;
  edgeId?: string;
};

const BUILTIN_FIELD_SEGMENTS = new Set(["name", "id"]);

type ReferenceLocation = {
  path?: string;
  beatId?: string;
  edgeId?: string;
};

function walkGateExpressions(
  gates: GateExpression[] | undefined,
  visit: (key: string, location: ReferenceLocation) => void,
  location: ReferenceLocation,
): void {
  if (!gates?.length) {
    return;
  }
  for (const gate of gates) {
    switch (gate.op) {
      case "eq":
        if (gate.source === "attribute" && gate.key) {
          visit(gate.key, location);
        }
        break;
      case "gt":
        if (gate.key) {
          visit(gate.key, location);
        }
        break;
      case "and":
      case "or":
        walkGateExpressions(gate.gates, visit, location);
        break;
      case "not":
        if (gate.gate) {
          walkGateExpressions([gate.gate], visit, location);
        }
        break;
      default:
        break;
    }
  }
}

function walkListenerStateCondition(
  condition: ListenerStateCondition | null | undefined,
  visit: (key: string, location: ReferenceLocation) => void,
  location: ReferenceLocation,
): void {
  if (!condition) {
    return;
  }
  if (condition.op === "eq") {
    if (condition.source === "attribute" && condition.key) {
      visit(condition.key, location);
    }
    return;
  }
  if (condition.op === "not") {
    if (condition.gate.source === "attribute" && condition.gate.key) {
      visit(condition.gate.key, location);
    }
    return;
  }
  for (const gate of condition.gates) {
    walkListenerStateCondition(gate, visit, location);
  }
}

function visitEffectKey(
  effect: StoryEffect,
  visit: (key: string, location: ReferenceLocation) => void,
  location: ReferenceLocation,
): void {
  const key = effect.key;
  if (!key) {
    return;
  }
  if (effect.op === "setAttribute") {
    visit(key, location);
    return;
  }
  if (
    (effect.op === "increment" || effect.op === "decrement" || effect.op === "toggle") &&
    isPathShaped(key)
  ) {
    visit(key, location);
  }
}

function walkEffects(
  effects: StoryEffect[] | undefined,
  visit: (key: string, location: ReferenceLocation) => void,
  location: ReferenceLocation,
): void {
  for (const effect of effects ?? []) {
    visitEffectKey(effect, visit, location);
  }
}

function walkSceneRulesGraph(
  document: StoryDocument,
  visit: (key: string, location: ReferenceLocation) => void,
): void {
  for (const scene of document.scenes) {
    for (const listener of readSceneRules(scene)) {
      const location = {
        path: `scenes/${scene.id}/sceneRules/${listener.id}`,
      };
      walkListenerStateCondition(readListenerStateCondition(listener), visit, location);
      walkEffects(readListenerApplyEffects(listener), visit, location);
    }
  }
}

function walkBeatListenersGraph(
  document: StoryDocument,
  visit: (key: string, location: ReferenceLocation) => void,
): void {
  for (const beat of document.beats) {
    for (const listener of readBeatListeners(beat)) {
      const location = {
        beatId: beat.id,
        path: `beats/${beat.id}/beatListeners/${listener.id}`,
      };
      walkListenerStateCondition(readListenerStateCondition(listener), visit, location);
      walkEffects(readListenerApplyEffects(listener), visit, location);
    }
  }
}

function walkListenerGraph(
  document: StoryDocument,
  visit: (key: string, location: ReferenceLocation) => void,
): void {
  walkBeatListenersGraph(document, visit);
  walkSceneRulesGraph(document, visit);
  for (const beat of document.beats) {
    if (beat.kind !== "liveSet") {
      continue;
    }
    const body = readLiveSetBody(beat);
    for (const listener of body.listeners) {
      const location = {
        beatId: beat.id,
        path: `beats/${beat.id}/listeners/${listener.id}`,
      };
      walkListenerStateCondition(readListenerStateCondition(listener), visit, location);
      walkEffects(readListenerApplyEffects(listener), visit, location);
    }
  }
}

export function collectAttributeReferenceKeys(document: StoryDocument): string[] {
  const keys = new Set<string>();
  const visit = (key: string) => keys.add(key);

  for (const beat of document.beats) {
    const location = { beatId: beat.id, path: `beats/${beat.id}` };
    walkGateExpressions(beat.enterGates, (key) => visit(key), location);
    walkEffects(beat.onEnter, (key) => visit(key), location);
  }

  for (const edge of document.edges.beat) {
    const location = { edgeId: edge.id, beatId: edge.fromBeatId, path: `edges/beat/${edge.id}` };
    walkGateExpressions(edge.gates, (key) => visit(key), location);
    walkEffects(edge.effects, (key) => visit(key), location);
  }

  walkListenerGraph(document, (key) => visit(key));

  return [...keys];
}

function definitionsForKind(
  document: StoryDocument,
  kind: "story" | "act" | "scene" | "beat" | "character" | "location",
) {
  return document.entityAttributeDefinitions[kind] ?? [];
}

function entityExists(
  document: StoryDocument,
  kind: "story" | "act" | "scene" | "beat" | "character" | "location",
  entityId: string,
): boolean {
  switch (kind) {
    case "story":
      return entityId.length > 0;
    case "act":
      return document.acts.some((act) => act.id === entityId);
    case "scene":
      return document.scenes.some((scene) => scene.id === entityId);
    case "beat":
      return document.beats.some((beat) => beat.id === entityId);
    case "character":
      return (document.libraries.characters ?? []).some((character) => character.id === entityId);
    case "location":
      return (document.libraries.sets ?? []).some((set) =>
        (set.locations ?? []).some((location) => location.id === entityId),
      );
    default:
      return false;
  }
}

function fieldSegmentIsValid(
  document: StoryDocument,
  kind: "story" | "act" | "scene" | "beat" | "character" | "location",
  field: string,
): boolean {
  if (BUILTIN_FIELD_SEGMENTS.has(field)) {
    return true;
  }
  return definitionsForKind(document, kind).some(
    (definition) => definition.machineName === field,
  );
}

type PathResolution =
  | { status: "valid" }
  | { status: "flat" }
  | { status: "missing_entity"; kind: string; entityId: string }
  | { status: "missing_field"; kind: string; field: string };

function resolveAttributePath(document: StoryDocument, key: string): PathResolution {
  if (!isPathShaped(key)) {
    return { status: "flat" };
  }

  const segments = key.split(".").filter((segment) => segment.length > 0);
  if (segments.length < 2) {
    return { status: "flat" };
  }

  const root = segments[0]!;
  const kind = PATH_ROOT_KIND[root];
  if (!kind) {
    return { status: "flat" };
  }

  if (kind === "story") {
    if (segments.length === 2) {
      const field = segments[1]!;
      return fieldSegmentIsValid(document, "story", field)
        ? { status: "valid" }
        : { status: "missing_field", kind: "story", field };
    }
    return { status: "missing_field", kind: "story", field: segments.slice(1).join(".") };
  }

  const entityId = segments[1]!;
  if (!entityExists(document, kind, entityId)) {
    return { status: "missing_entity", kind, entityId };
  }

  if (segments.length === 2) {
    return { status: "valid" };
  }

  if (segments.length === 3) {
    const field = segments[2]!;
    return fieldSegmentIsValid(document, kind, field)
      ? { status: "valid" }
      : { status: "missing_field", kind, field };
  }

  return {
    status: "missing_field",
    kind,
    field: segments.slice(2).join("."),
  };
}

function terminalFieldForKind(
  _document: StoryDocument,
  kind: "story" | "act" | "scene" | "beat" | "character" | "location",
  key: string,
): string | null {
  if (!isPathShaped(key)) {
    return null;
  }
  const segments = key.split(".").filter(Boolean);
  if (kind === "story" && segments[0] === "story" && segments.length >= 2) {
    return segments[1] ?? null;
  }
  const root = segments[0];
  const mapped = root ? PATH_ROOT_KIND[root] : undefined;
  if (mapped !== kind || segments.length < 3) {
    return null;
  }
  return segments[2] ?? null;
}

function actHasDefinitionValue(document: StoryDocument, machineName: string): boolean {
  return document.acts.some(
    (act) =>
      act.attributeValues != null &&
      Object.prototype.hasOwnProperty.call(act.attributeValues, machineName),
  );
}

export function actHasDefinitionReference(
  document: StoryDocument,
  machineName: string,
): boolean {
  for (const key of collectAttributeReferenceKeys(document)) {
    const field = terminalFieldForKind(document, "act", key);
    if (field === machineName) {
      return true;
    }
  }
  return false;
}

export function isActDefinitionInUse(
  document: StoryDocument,
  machineName: string,
): boolean {
  return (
    actHasDefinitionValue(document, machineName) ||
    actHasDefinitionReference(document, machineName)
  );
}

function sceneHasDefinitionValue(document: StoryDocument, machineName: string): boolean {
  return document.scenes.some(
    (scene) =>
      scene.attributeValues != null &&
      Object.prototype.hasOwnProperty.call(scene.attributeValues, machineName),
  );
}

export function sceneHasDefinitionReference(document: StoryDocument, machineName: string): boolean {
  for (const key of collectAttributeReferenceKeys(document)) {
    const field = terminalFieldForKind(document, "scene", key);
    if (field === machineName) {
      return true;
    }
  }
  return false;
}

export function isSceneDefinitionInUse(
  document: StoryDocument,
  machineName: string,
): boolean {
  return (
    sceneHasDefinitionValue(document, machineName) ||
    sceneHasDefinitionReference(document, machineName)
  );
}

function beatHasDefinitionValue(document: StoryDocument, machineName: string): boolean {
  return document.beats.some(
    (beat) =>
      beat.attributeValues != null &&
      Object.prototype.hasOwnProperty.call(beat.attributeValues, machineName),
  );
}

export function beatHasDefinitionReference(
  document: StoryDocument,
  machineName: string,
): boolean {
  for (const key of collectAttributeReferenceKeys(document)) {
    const field = terminalFieldForKind(document, "beat", key);
    if (field === machineName) {
      return true;
    }
  }
  return false;
}

export function isBeatDefinitionInUse(
  document: StoryDocument,
  machineName: string,
): boolean {
  return (
    beatHasDefinitionValue(document, machineName) ||
    beatHasDefinitionReference(document, machineName)
  );
}

function storyHasDefinitionValue(document: StoryDocument, machineName: string): boolean {
  return (
    document.storyAttributeValues != null &&
    Object.prototype.hasOwnProperty.call(document.storyAttributeValues, machineName)
  );
}

export function storyHasDefinitionReference(
  document: StoryDocument,
  machineName: string,
): boolean {
  for (const key of collectAttributeReferenceKeys(document)) {
    const field = terminalFieldForKind(document, "story", key);
    if (field === machineName) {
      return true;
    }
  }
  return false;
}

export function isStoryDefinitionInUse(
  document: StoryDocument,
  machineName: string,
): boolean {
  return (
    storyHasDefinitionValue(document, machineName) ||
    storyHasDefinitionReference(document, machineName)
  );
}

function characterHasDefinitionValue(document: StoryDocument, machineName: string): boolean {
  return (document.libraries.characters ?? []).some(
    (character) =>
      character.attributeValues != null &&
      Object.prototype.hasOwnProperty.call(character.attributeValues, machineName),
  );
}

export function characterHasDefinitionReference(
  document: StoryDocument,
  machineName: string,
): boolean {
  for (const key of collectAttributeReferenceKeys(document)) {
    const field = terminalFieldForKind(document, "character", key);
    if (field === machineName) {
      return true;
    }
  }
  return false;
}

export function isCharacterDefinitionInUse(
  document: StoryDocument,
  machineName: string,
): boolean {
  return (
    characterHasDefinitionValue(document, machineName) ||
    characterHasDefinitionReference(document, machineName)
  );
}

function locationHasDefinitionValue(document: StoryDocument, machineName: string): boolean {
  for (const set of document.libraries.sets ?? []) {
    for (const location of set.locations ?? []) {
      if (
        location.attributeValues != null &&
        Object.prototype.hasOwnProperty.call(location.attributeValues, machineName)
      ) {
        return true;
      }
    }
  }
  return false;
}

export function locationHasDefinitionReference(
  document: StoryDocument,
  machineName: string,
): boolean {
  for (const key of collectAttributeReferenceKeys(document)) {
    const field = terminalFieldForKind(document, "location", key);
    if (field === machineName) {
      return true;
    }
  }
  return false;
}

export function isLocationDefinitionInUse(
  document: StoryDocument,
  machineName: string,
): boolean {
  return (
    locationHasDefinitionValue(document, machineName) ||
    locationHasDefinitionReference(document, machineName)
  );
}

export function validateAttributeReferences(document: StoryDocument): {
  errors: AttributeReferenceIssue[];
  warnings: AttributeReferenceIssue[];
} {
  const errors: AttributeReferenceIssue[] = [];
  const warnings: AttributeReferenceIssue[] = [];
  const missingDefinitions = new Set<string>();

  const visitLocated = (key: string, location: ReferenceLocation) => {
    const resolution = resolveAttributePath(document, key);
    if (resolution.status === "flat") {
      errors.push({
        code: "UNKNOWN_ATTRIBUTE_REFERENCE",
        message: `Attribute reference "${key}" must use a dot path (for example scenes.<id>.<field>).`,
        ...location,
      });
      return;
    }
    if (resolution.status === "missing_entity") {
      errors.push({
        code: "UNKNOWN_ATTRIBUTE_REFERENCE",
        message: `Attribute reference "${key}" points at missing ${resolution.kind} "${resolution.entityId}".`,
        ...location,
      });
      warnings.push({
        code: "DANGLING_ATTRIBUTE_PATH",
        message: `Attribute path "${key}" may be stale after an ID change.`,
        ...location,
      });
      return;
    }
    if (resolution.status === "missing_field") {
      errors.push({
        code: "UNKNOWN_ATTRIBUTE_REFERENCE",
        message: `Attribute reference "${key}" points at unknown field "${resolution.field}".`,
        ...location,
      });
      const field = terminalFieldForKind(
        document,
        resolution.kind as "story" | "act" | "scene" | "beat" | "character" | "location",
        key,
      );
      if (field && !BUILTIN_FIELD_SEGMENTS.has(field)) {
        missingDefinitions.add(`${resolution.kind}:${field}`);
      }
    }
  };

  for (const beat of document.beats) {
    const location = { beatId: beat.id, path: `beats/${beat.id}` };
    walkGateExpressions(beat.enterGates, visitLocated, location);
    walkEffects(beat.onEnter, visitLocated, location);
  }

  for (const edge of document.edges.beat) {
    const location = { edgeId: edge.id, beatId: edge.fromBeatId, path: `edges/beat/${edge.id}` };
    walkGateExpressions(edge.gates, visitLocated, location);
    walkEffects(edge.effects, visitLocated, location);
  }

  walkListenerGraph(document, visitLocated);

  for (const entry of missingDefinitions) {
    const [kind, machineName] = entry.split(":");
    if (!kind || !machineName) {
      continue;
    }
    const hasDefinition = definitionsForKind(
      document,
      kind as "story" | "act" | "scene" | "beat" | "character",
    ).some((definition) => definition.machineName === machineName);
    if (!hasDefinition) {
      errors.push({
        code: "ATTRIBUTE_DEFINITION_IN_USE",
        message: `Story content still references ${kind} field "${machineName}" but the definition is missing.`,
        path: `entityAttributeDefinitions/${kind}/${machineName}`,
      });
    }
  }

  return { errors, warnings };
}