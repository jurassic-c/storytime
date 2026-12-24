import type { StoryDocument } from "@storytime/schema";

import { sceneDisplayName } from "./entity-display-name.js";
import type { ValidationIssue } from "./story-validation-service.js";

function libraryCharacterIds(document: StoryDocument): Set<string> {
  return new Set((document.libraries.characters ?? []).map((character) => character.id));
}

export function validateSceneCharacterAssignments(document: StoryDocument): ValidationIssue[] {
  const errors: ValidationIssue[] = [];
  const libraryIds = libraryCharacterIds(document);

  for (const scene of document.scenes) {
    const sceneName = sceneDisplayName(scene);
    const attachedCharacterIds = scene.attachedCharacterIds ?? [];

    for (const id of attachedCharacterIds) {
      if (!libraryIds.has(id)) {
        errors.push({
          code: "SCENE_UNKNOWN_CHARACTER_ID",
          message: `${sceneName} — attached character ${id} is missing from the story library`,
          path: `scenes/${scene.id}/attachedCharacterIds`,
          sceneId: scene.id,
        });
      }
    }
  }

  return errors;
}