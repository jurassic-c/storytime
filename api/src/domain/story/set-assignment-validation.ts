import type { StoryDocument } from "@storytime/schema";

import { sceneDisplayName } from "./entity-display-name.js";
import type { ValidationIssue } from "./story-validation-service.js";

function librarySetIds(document: StoryDocument): Set<string> {
  return new Set((document.libraries.sets ?? []).map((set) => set.id));
}

export function validateSceneSetAssignments(document: StoryDocument): ValidationIssue[] {
  const errors: ValidationIssue[] = [];
  const libraryIds = librarySetIds(document);

  for (const scene of document.scenes) {
    const sceneName = sceneDisplayName(scene);
    const attachedSetIds = scene.attachedSetIds ?? [];

    if (attachedSetIds.length === 0) {
      errors.push({
        code: "SCENE_NO_ATTACHED_SETS",
        message: `${sceneName} — add at least one attached set`,
        path: `scenes/${scene.id}/attachedSetIds`,
        sceneId: scene.id,
      });
      continue;
    }

    for (const id of attachedSetIds) {
      if (!libraryIds.has(id)) {
        errors.push({
          code: "SCENE_UNKNOWN_SET_ID",
          message: `${sceneName} — attached set ${id} is missing from the story library`,
          path: `scenes/${scene.id}/attachedSetIds`,
          sceneId: scene.id,
        });
      }
    }

    const activeId = scene.activeSetId;
    const activePresent = activeId != null && String(activeId).length > 0;

    if (activePresent && !attachedSetIds.includes(activeId)) {
      errors.push({
        code: "SCENE_ACTIVE_NOT_ATTACHED",
        message: `${sceneName} — active set must be one of the attached sets`,
        path: `scenes/${scene.id}/activeSetId`,
        sceneId: scene.id,
      });
    } else if (activePresent && !libraryIds.has(activeId)) {
      errors.push({
        code: "SCENE_UNKNOWN_SET_ID",
        message: `${sceneName} — attached set ${activeId} is missing from the story library`,
        path: `scenes/${scene.id}/activeSetId`,
        sceneId: scene.id,
      });
    } else if (!activePresent) {
      errors.push({
        code: "SCENE_NO_ACTIVE_SET",
        message: `${sceneName} — choose an active set among attachments`,
        path: `scenes/${scene.id}/activeSetId`,
        sceneId: scene.id,
      });
    }
  }

  return errors;
}