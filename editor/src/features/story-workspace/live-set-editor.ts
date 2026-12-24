import { isLiveSetConverted } from "@storytime/schema";

import type { StoryGraphDocument } from "./story-document-types.js";

export function isConvertedStoryDocument(document: StoryGraphDocument): boolean {
  return isLiveSetConverted(document);
}