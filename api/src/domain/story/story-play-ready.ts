import type { StoryDocument } from "@storytime/schema";

import type { StoryValidationResult } from "./story-validation-service.js";

const PLAY_READY_BLOCKING_WARNING_CODES = new Set([
  "MERGE_DEFAULT_SET_DISAGREEMENT",
  "DEFAULT_SET_PATH_ENUM_CAP_EXCEEDED",
]);

export function isStoryPlayReady(
  validation: StoryValidationResult,
  document?: Pick<StoryDocument, "authoringMeta">,
): boolean {
  if (document?.authoringMeta?.liveSetBeatsMigration?.status === "needs_author") {
    return false;
  }
  if (validation.errors.length > 0) {
    return false;
  }
  if (
    validation.warnings.some((issue) =>
      PLAY_READY_BLOCKING_WARNING_CODES.has(issue.code),
    )
  ) {
    return false;
  }
  return true;
}