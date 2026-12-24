import {
  readBeatListeners,
  readListenerApplyEffects,
  readListenerFollowPathEdgeId,
  readLiveSetBody,
  readSceneRules,
  type StoryDocument,
} from "@storytime/schema";

import type { ValidationIssue } from "./story-validation-service.js";

export function validateSceneRulesHosts(document: StoryDocument): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  for (const scene of document.scenes) {
    for (const listener of readSceneRules(scene)) {
      if (readListenerFollowPathEdgeId(listener) != null) {
        issues.push({
          code: "FOLLOW_PATH_ON_SCENE_RULE",
          message:
            "Scene rules can only apply effects — move follow-path listeners to a Live Set beat.",
          path: `scenes/${scene.id}/sceneRules/${listener.id}`,
          sceneId: scene.id,
        });
      }
    }
  }
  return issues;
}

export function validateApplyEffectsOnLiveSet(document: StoryDocument): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  for (const beat of document.beats) {
    if (beat.kind !== "liveSet") {
      continue;
    }
    for (const listener of readLiveSetBody(beat).listeners) {
      if (readListenerApplyEffects(listener).length === 0) {
        continue;
      }
      issues.push({
        code: "APPLY_EFFECTS_ON_LIVE_SET",
        message:
          "Live Set follow-path listeners cannot apply effects — use Scene rules for scene-wide effects or Beat listeners on this Live Set.",
        path: `beats/${beat.id}/body/listeners/${listener.id}`,
        beatId: beat.id,
      });
    }
  }
  return issues;
}

export function validateBeatListenersHosts(document: StoryDocument): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  for (const beat of document.beats) {
    for (const listener of readBeatListeners(beat)) {
      if (readListenerFollowPathEdgeId(listener) != null) {
        issues.push({
          code: "FOLLOW_PATH_ON_BEAT_LISTENER",
          message:
            "Beat listeners can only apply effects — use Follow-path listeners on a Live Set beat for path selection.",
          path: `beats/${beat.id}/beatListeners/${listener.id}`,
          beatId: beat.id,
        });
      }
    }
  }
  return issues;
}