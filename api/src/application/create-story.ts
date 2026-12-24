import {
  createMinimalStoryDocument,
  withDefaultSetOnAllScenes,
} from "../domain/story/minimal-story-graph-factory.js";
import type { IdGenerator } from "../domain/ports/id-generator.js";
import type { StoryRecord, StoryRepository } from "../domain/ports/story-repository.js";
import type { Clock } from "../domain/ports/clock.js";

export type CreateStoryInput = {
  ownerAccountId: string;
  title?: string | null;
};

export type CreateStoryDeps = {
  storyRepository: StoryRepository;
  idGenerator: IdGenerator;
  clock: Clock;
};

export function createCreateStory(deps: CreateStoryDeps) {
  return async function createStory(input: CreateStoryInput): Promise<StoryRecord> {
    const now = deps.clock.now();
    const storyId = deps.idGenerator.generateId();
    const document = withDefaultSetOnAllScenes(
      createMinimalStoryDocument({
        storyId,
        title: input.title,
        convertedAt: now.toISOString(),
      }),
    );

    return deps.storyRepository.create({
      id: storyId,
      ownerAccountId: input.ownerAccountId,
      title: document.title,
      version: document.version,
      document,
      createdAt: now,
      updatedAt: now,
    });
  };
}

export type CreateStory = ReturnType<typeof createCreateStory>;