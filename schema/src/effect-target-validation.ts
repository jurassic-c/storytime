import { fieldFromAttributePath, PATH_ROOT_KIND } from "./attribute-path-roots.js";
import type { StoryDocument, StoryEffect } from "./story-document.js";

export type EffectTargetValueType =
  | "string"
  | "integer"
  | "number"
  | "boolean"
  | "unknown"
  | null;

function flagValueKind(initial: unknown): "boolean" | "numeric" | "other" {
  if (typeof initial === "boolean") {
    return "boolean";
  }
  if (typeof initial === "number" && Number.isFinite(initial)) {
    return "numeric";
  }
  if (typeof initial === "string" && initial.trim() !== "" && !Number.isNaN(Number(initial))) {
    return "numeric";
  }
  return "other";
}

/** Resolves the declared value type for a story flag key or dot-shaped attribute path. */
export function effectTargetValueType(
  document: StoryDocument,
  key: string,
): EffectTargetValueType {
  const trimmed = key.trim();
  if (!trimmed) {
    return "unknown";
  }
  if (!trimmed.includes(".")) {
    const flag = (document.libraries.flags ?? []).find(
      (entry) =>
        entry != null &&
        typeof entry === "object" &&
        (entry as { key?: string }).key === trimmed,
    ) as { initial?: unknown } | undefined;
    if (!flag) {
      return "unknown";
    }
    const kind = flagValueKind(flag.initial);
    if (kind === "boolean") {
      return "boolean";
    }
    if (kind === "numeric") {
      return "number";
    }
    return "unknown";
  }

  const root = trimmed.split(".")[0];
  if (!root || !(root in PATH_ROOT_KIND)) {
    return null;
  }
  const defKind = PATH_ROOT_KIND[root]!;
  const field = fieldFromAttributePath(trimmed);
  if (!field) {
    return "unknown";
  }
  const definition = (document.entityAttributeDefinitions[defKind] ?? []).find(
    (item) => item.machineName === field,
  );
  return definition?.valueType ?? "unknown";
}

export type RelativeEffectTargetProblem =
  | { kind: "increment_decrement_non_numeric"; valueType: "boolean" | "string" }
  | { kind: "toggle_non_boolean"; valueType: "string" | "integer" | "number" };

/** Returns a structured mismatch for increment/decrement/toggle, or null when valid or not applicable. */
export function relativeEffectTargetProblem(
  document: StoryDocument,
  effect: StoryEffect,
): RelativeEffectTargetProblem | null {
  const key = effect.key?.trim();
  if (!key) {
    return null;
  }
  const valueType = effectTargetValueType(document, key);
  if (effect.op === "increment" || effect.op === "decrement") {
    if (valueType === "boolean") {
      return { kind: "increment_decrement_non_numeric", valueType: "boolean" };
    }
    if (valueType === "string") {
      return { kind: "increment_decrement_non_numeric", valueType: "string" };
    }
    return null;
  }
  if (effect.op === "toggle") {
    if (valueType === "string" || valueType === "integer" || valueType === "number") {
      return { kind: "toggle_non_boolean", valueType };
    }
  }
  return null;
}