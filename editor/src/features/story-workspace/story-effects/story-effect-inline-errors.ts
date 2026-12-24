import { relativeEffectTargetProblem, type StoryDocument, type StoryEffect } from "@storytime/schema";

export function storyEffectRowInlineError(
  document: StoryDocument,
  effect: StoryEffect,
): string | null {
  const key = effect.key?.trim() ?? "";
  if (!key) {
    return null;
  }
  const problem = relativeEffectTargetProblem(document, effect);
  if (!problem) {
    return null;
  }
  const label = fieldLabel(key);
  if (problem.kind === "increment_decrement_non_numeric") {
    const verb = effect.op === "decrement" ? "Decrement" : "Increment";
    return `${verb} needs a numeric attribute — ${label} is not numeric.`;
  }
  return `Toggle needs a boolean attribute — ${label} is not boolean.`;
}

function fieldLabel(key: string): string {
  if (!key.includes(".")) {
    return key;
  }
  const segments = key.split(".").filter(Boolean);
  return segments[segments.length - 1] ?? key;
}