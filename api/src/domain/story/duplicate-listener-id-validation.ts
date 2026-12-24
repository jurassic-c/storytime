import { readLiveSetBody, type StoryDocument } from "@storytime/schema";

import type { ValidationIssue } from "./story-validation-service.js";
import { sceneDisplayName } from "./entity-display-name.js";

type ListenerRef = {
  id: string;
  path: string;
  beatId?: string;
};

type SceneBeats = StoryDocument["beats"];

function collectSceneListenerRefs(
  scene: StoryDocument["scenes"][number],
  sceneBeats: SceneBeats,
): ListenerRef[] {
  const refs: ListenerRef[] = [];
  for (const rule of scene.sceneRules ?? []) {
    refs.push({
      id: rule.id,
      path: `scenes/${scene.id}/sceneRules/${rule.id}`,
    });
  }
  for (const beat of sceneBeats) {
    for (const listener of beat.beatListeners ?? []) {
      refs.push({
        id: listener.id,
        path: `beats/${beat.id}/beatListeners/${listener.id}`,
        beatId: beat.id,
      });
    }
    if (beat.kind !== "liveSet") {
      continue;
    }
    const body = readLiveSetBody(beat);
    for (const listener of body?.listeners ?? []) {
      refs.push({
        id: listener.id,
        path: `beats/${beat.id}/body/listeners/${listener.id}`,
        beatId: beat.id,
      });
    }
  }
  return refs;
}

function groupBeatsByScene(document: StoryDocument): Map<string, SceneBeats> {
  const bySceneId = new Map<string, SceneBeats>();
  for (const beat of document.beats) {
    const bucket = bySceneId.get(beat.sceneId);
    if (bucket) {
      bucket.push(beat);
    } else {
      bySceneId.set(beat.sceneId, [beat]);
    }
  }
  return bySceneId;
}

export function validateDuplicateListenerIds(
  document: StoryDocument,
): ValidationIssue[] {
  const warnings: ValidationIssue[] = [];
  const beatsByScene = groupBeatsByScene(document);
  for (const scene of document.scenes) {
    const refs = collectSceneListenerRefs(scene, beatsByScene.get(scene.id) ?? []);
    const seen = new Map<string, ListenerRef>();
    for (const ref of refs) {
      const prior = seen.get(ref.id);
      if (!prior) {
        seen.set(ref.id, ref);
        continue;
      }
      warnings.push({
        code: "DUPLICATE_LISTENER_ID",
        message: `${sceneDisplayName(scene)} uses listener id "${ref.id}" in more than one place (scene rules, beat listeners, or Live Set listeners). Rename one copy so ids stay unique within the scene.`,
        sceneId: scene.id,
        beatId: ref.beatId ?? prior.beatId,
        path: ref.path,
      });
    }
  }
  return warnings;
}