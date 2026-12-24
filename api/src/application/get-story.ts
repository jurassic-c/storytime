import type { StoryRecord, StoryRepository } from "../domain/ports/story-repository.js";

export class StoryNotFoundError extends Error {
  constructor() {
    super("story not found");
    this.name = "StoryNotFoundError";
  }
}

export class StoryForbiddenError extends Error {
  constructor() {
    super("story forbidden");
    this.name = "StoryForbiddenError";
  }
}

export type GetStoryInput = {
  storyId: string;
  ownerAccountId: string;
};

export type GetStoryDeps = {
  storyRepository: StoryRepository;
};

export function createGetStory(deps: GetStoryDeps) {
  return async function getStory(input: GetStoryInput): Promise<StoryRecord> {
    const story = await deps.storyRepository.findById(input.storyId);
    if (!story) {
      throw new StoryNotFoundError();
    }
    if (story.ownerAccountId !== input.ownerAccountId) {
      throw new StoryForbiddenError();
    }
    return story;
  };
}

export type GetStory = ReturnType<typeof createGetStory>;