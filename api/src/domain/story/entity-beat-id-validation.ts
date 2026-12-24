import { ENTITY_ID_PATTERN, type StoryDocument } from "@storytime/schema";

import type { ValidationIssue } from "./story-validation-service.js";

export function validateBeatEntityIds(document: StoryDocument): ValidationIssue[] {
  const errors: ValidationIssue[] = [];
  const seen = new Set<string>();

  for (const beat of document.beats) {
    if (!ENTITY_ID_PATTERN.test(beat.id)) {
      errors.push({
        code: "INVALID_ENTITY_ID",
        message: `Beat ID "${beat.id}" is not a valid snake_case identifier.`,
        path: `beats/${beat.id}/id`,
        beatId: beat.id,
      });
    }
    if (seen.has(beat.id)) {
      errors.push({
        code: "DUPLICATE_ENTITY_ID",
        message: `More than one beat uses ID "${beat.id}".`,
        path: `beats/${beat.id}/id`,
        beatId: beat.id,
      });
    }
    seen.add(beat.id);
  }

  return errors;
}