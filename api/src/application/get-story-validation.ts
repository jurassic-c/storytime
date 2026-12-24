import type { StoryValidationResult } from "../domain/story/story-validation-service.js";
import { storyValidationService } from "../domain/story/story-validation-service.js";
import type { StoryRecord, StoryRepository } from "../domain/ports/story-repository.js";
import {
  StoryForbiddenError,
  StoryNotFoundError,
} from "./get-story.js";

export type GetStoryValidationInput = {
  storyId: string;
  ownerAccountId: string;
};

export type GetStoryValidationOutput = {
  story: StoryRecord;
  validation: StoryValidationResult;
};

export type GetStoryValidationDeps = {
  storyRepository: StoryRepository;
};

export function createGetStoryValidation(deps: GetStoryValidationDeps) {
  return async function getStoryValidation(
    input: GetStoryValidationInput,
  ): Promise<GetStoryValidationOutput> {
    const story = await deps.storyRepository.findById(input.storyId);
    if (!story) {
      throw new StoryNotFoundError();
    }
    if (story.ownerAccountId !== input.ownerAccountId) {
      throw new StoryForbiddenError();
    }
    const validation = storyValidationService.validate(story.document);
    return { story, validation };
  };
}

export type GetStoryValidation = ReturnType<typeof createGetStoryValidation>;