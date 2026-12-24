import { ENTITY_ID_PATTERN, type StoryDocument } from "@storytime/schema";

import type { ValidationIssue } from "./story-validation-service.js";

export function validateSetLibraryIds(document: StoryDocument): ValidationIssue[] {
  const errors: ValidationIssue[] = [];
  const seen = new Set<string>();
  const sets = document.libraries.sets ?? [];

  for (const set of sets) {
    if (!ENTITY_ID_PATTERN.test(set.id)) {
      errors.push({
        code: "INVALID_ENTITY_ID",
        message: `Set ID "${set.id}" is not a valid snake_case identifier.`,
        path: `libraries/sets/${set.id}/id`,
      });
    }
    if (seen.has(set.id)) {
      errors.push({
        code: "DUPLICATE_ENTITY_ID",
        message: `More than one set uses ID "${set.id}".`,
        path: `libraries/sets/${set.id}/id`,
      });
    }
    seen.add(set.id);
  }

  return errors;
}