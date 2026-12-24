import { ENTITY_ID_PATTERN, type StoryDocument } from "@storytime/schema";

import type { ValidationIssue } from "./story-validation-service.js";

export function validateSceneEntityIds(document: StoryDocument): ValidationIssue[] {
  const errors: ValidationIssue[] = [];
  const seen = new Set<string>();

  for (const scene of document.scenes) {
    if (!ENTITY_ID_PATTERN.test(scene.id)) {
      errors.push({
        code: "INVALID_ENTITY_ID",
        message: `Scene ID "${scene.id}" is not a valid snake_case identifier.`,
        path: `scenes/${scene.id}/id`,
      });
    }
    if (seen.has(scene.id)) {
      errors.push({
        code: "DUPLICATE_ENTITY_ID",
        message: `More than one scene uses ID "${scene.id}".`,
        path: `scenes/${scene.id}/id`,
      });
    }
    seen.add(scene.id);
  }

  return errors;
}