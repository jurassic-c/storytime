import { createCreateStory } from "../../application/create-story.js";
import { createGetStory } from "../../application/get-story.js";
import { createListOwnedStories } from "../../application/list-owned-stories.js";
import { createGetStoryValidation } from "../../application/get-story-validation.js";
import { createUpdateStory } from "../../application/update-story.js";
import type { Clock } from "../../domain/ports/clock.js";
import type { IdGenerator } from "../../domain/ports/id-generator.js";
import type { StoryRepository } from "../../domain/ports/story-repository.js";
import { UuidIdGenerator } from "../id/uuid-id-generator.js";
import { InMemoryStoryRepository } from "../persistence/in-memory/story-repository.js";
import { SystemClock } from "../auth/system-clock.js";

export type StoryStack = {
  storyRepository: StoryRepository;
  idGenerator: IdGenerator;
  listOwnedStories: ReturnType<typeof createListOwnedStories>;
  createStory: ReturnType<typeof createCreateStory>;
  getStory: ReturnType<typeof createGetStory>;
  updateStory: ReturnType<typeof createUpdateStory>;
  getStoryValidation: ReturnType<typeof createGetStoryValidation>;
};

export type CreateStoryStackOptions = {
  storyRepository?: StoryRepository;
  idGenerator?: IdGenerator;
  clock?: Clock;
};

export function createStoryStack(options: CreateStoryStackOptions = {}): StoryStack {
  const storyRepository = options.storyRepository ?? new InMemoryStoryRepository();
  const idGenerator = options.idGenerator ?? new UuidIdGenerator();
  const clock = options.clock ?? new SystemClock();

  const listOwnedStories = createListOwnedStories({ storyRepository });
  const createStory = createCreateStory({
    storyRepository,
    idGenerator,
    clock,
  });
  const getStory = createGetStory({ storyRepository });
  const updateStory = createUpdateStory({ storyRepository, clock });
  const getStoryValidation = createGetStoryValidation({ storyRepository });

  return {
    storyRepository,
    idGenerator,
    listOwnedStories,
    createStory,
    getStory,
    updateStory,
    getStoryValidation,
  };
}