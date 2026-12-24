import type { LeanHypermediaDocument } from "@storytime/schema";

import type { StoryRecord } from "../domain/ports/story-repository.js";
import { isStoryPlayReady } from "../domain/story/story-play-ready.js";
import { storyValidationService } from "../domain/story/story-validation-service.js";
import {
  buildStoryResourceDocument,
  type BuildStoryResourceDocumentOptions,
} from "./story-hypermedia.js";

export function buildOwnedStoryResourceDocument(
  publicApiPrefix: string,
  story: StoryRecord,
  options: BuildStoryResourceDocumentOptions = {},
): LeanHypermediaDocument {
  const validation = storyValidationService.validate(story.document);
  const canUpdate = options.canUpdate ?? true;
  return buildStoryResourceDocument(publicApiPrefix, story, {
    canUpdate,
    playReady: isStoryPlayReady(validation, story.document),
  });
}