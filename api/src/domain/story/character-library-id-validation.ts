import { ENTITY_ID_PATTERN, type StoryDocument } from "@storytime/schema";

import type { ValidationIssue } from "./story-validation-service.js";

export function validateCharacterLibraryIds(document: StoryDocument): ValidationIssue[] {
  const errors: ValidationIssue[] = [];
  const seen = new Set<string>();
  const characters = document.libraries.characters ?? [];

  for (const character of characters) {
    if (!ENTITY_ID_PATTERN.test(character.id)) {
      errors.push({
        code: "INVALID_ENTITY_ID",
        message: `Character ID "${character.id}" is not a valid snake_case identifier.`,
        path: `libraries/characters/${character.id}/id`,
      });
    }
    if (seen.has(character.id)) {
      errors.push({
        code: "DUPLICATE_ENTITY_ID",
        message: `More than one character uses ID "${character.id}".`,
        path: `libraries/characters/${character.id}/id`,
      });
    }
    seen.add(character.id);
  }

  return errors;
}