import {
  readBeatListeners,
  readLiveSetBody,
  readListenerApplyEffects,
  readSceneRules,
  relativeEffectTargetProblem,
  type StoryDocument,
  type StoryEffect,
} from "@storytime/schema";

import type { ValidationIssue } from "./story-validation-service.js";

function relativeIssueMessage(
  effect: StoryEffect,
  key: string,
  problem: NonNullable<ReturnType<typeof relativeEffectTargetProblem>>,
): string {
  if (problem.kind === "increment_decrement_non_numeric") {
    if (problem.valueType === "boolean") {
      return `${effect.op} needs a numeric flag or attribute — "${key}" is boolean.`;
    }
    return `${effect.op} needs a numeric attribute — "${key}" is not numeric.`;
  }
  return `Toggle needs a boolean flag or attribute — "${key}" is not boolean.`;
}

function visitRelativeOpIssue(
  document: StoryDocument,
  effect: StoryEffect,
  location: { path?: string; beatId?: string; edgeId?: string; sceneId?: string },
  push: (issue: ValidationIssue) => void,
): void {
  const key = effect.key?.trim();
  if (!key) {
    return;
  }
  const problem = relativeEffectTargetProblem(document, effect);
  if (!problem) {
    return;
  }
  push({
    code: "INVALID_RELATIVE_EFFECT_TARGET",
    message: relativeIssueMessage(effect, key, problem),
    ...location,
  });
}

function visitEffects(
  document: StoryDocument,
  effects: StoryEffect[] | undefined,
  location: { path?: string; beatId?: string; edgeId?: string; sceneId?: string },
  push: (issue: ValidationIssue) => void,
): void {
  for (const effect of effects ?? []) {
    if (effect.op === "increment" || effect.op === "decrement" || effect.op === "toggle") {
      visitRelativeOpIssue(document, effect, location, push);
    }
  }
}

export function validateEffectOpsAgainstAttributeDefs(
  document: StoryDocument,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const push = (issue: ValidationIssue) => issues.push(issue);

  for (const scene of document.scenes) {
    for (const listener of readSceneRules(scene)) {
      visitEffects(
        document,
        readListenerApplyEffects(listener),
        {
          path: `scenes/${scene.id}/sceneRules/${listener.id}/applyEffects`,
          sceneId: scene.id,
        },
        push,
      );
    }
  }

  for (const beat of document.beats) {
    visitEffects(document, beat.onEnter, { beatId: beat.id, path: `beats/${beat.id}/onEnter` }, push);
    for (const listener of readBeatListeners(beat)) {
      visitEffects(
        document,
        readListenerApplyEffects(listener),
        {
          beatId: beat.id,
          path: `beats/${beat.id}/beatListeners/${listener.id}/applyEffects`,
        },
        push,
      );
    }
    if (beat.kind === "liveSet") {
      const body = readLiveSetBody(beat);
      for (const listener of body.listeners) {
        visitEffects(
          document,
          readListenerApplyEffects(listener),
          {
            beatId: beat.id,
            path: `beats/${beat.id}/listeners/${listener.id}/applyEffects`,
          },
          push,
        );
      }
    }
  }

  for (const edge of document.edges.beat) {
    visitEffects(document, edge.effects, {
      edgeId: edge.id,
      beatId: edge.fromBeatId,
      path: `edges/beat/${edge.id}/effects`,
    }, push);
  }

  return issues;
}