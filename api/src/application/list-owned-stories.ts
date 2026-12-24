import type { StoryRecord, StoryRepository } from "../domain/ports/story-repository.js";

export type ListOwnedStoriesInput = {
  ownerAccountId: string;
};

export type ListOwnedStoriesDeps = {
  storyRepository: StoryRepository;
};

export function createListOwnedStories(deps: ListOwnedStoriesDeps) {
  return async function listOwnedStories(
    input: ListOwnedStoriesInput,
  ): Promise<StoryRecord[]> {
    const stories = await deps.storyRepository.listOwnedByAccount(
      input.ownerAccountId,
    );
    return [...stories].sort(
      (left, right) => right.updatedAt.getTime() - left.updatedAt.getTime(),
    );
  };
}

export type ListOwnedStories = ReturnType<typeof createListOwnedStories>;