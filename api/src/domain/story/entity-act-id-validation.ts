import { ENTITY_ID_PATTERN, type StoryDocument } from "@storytime/schema";

import type { ValidationIssue } from "./story-validation-service.js";

export function validateActEntityIds(document: StoryDocument): ValidationIssue[] {
  const errors: ValidationIssue[] = [];
  const seen = new Set<string>();

  for (const act of document.acts) {
    if (!ENTITY_ID_PATTERN.test(act.id)) {
      errors.push({
        code: "INVALID_ENTITY_ID",
        message: `Act ID "${act.id}" is not a valid snake_case identifier.`,
        path: `acts/${act.id}/id`,
      });
    }
    if (seen.has(act.id)) {
      errors.push({
        code: "DUPLICATE_ENTITY_ID",
        message: `More than one act uses ID "${act.id}".`,
        path: `acts/${act.id}/id`,
      });
    }
    seen.add(act.id);
  }

  return errors;
}