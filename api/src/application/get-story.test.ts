import { describe, expect, it } from "vitest";

import { InMemoryStoryRepository } from "../adapters/persistence/in-memory/story-repository.js";
import { createMinimalStoryDocument } from "../domain/story/minimal-story-graph-factory.js";
import {
  StoryForbiddenError,
  StoryNotFoundError,
  createGetStory,
} from "./get-story.js";

describe("GetStory", () => {
  it("returns the story when the caller owns it", async () => {
    const repo = new InMemoryStoryRepository();
    const document = createMinimalStoryDocument({ storyId: "story-1" });
    repo.createSync({
      id: "story-1",
      ownerAccountId: "acct-owner",
      title: "Untitled story",
      version: "1.0.0",
      document,
      createdAt: new Date("2026-12-08T20:00:00.000Z"),
      updatedAt: new Date("2026-12-08T20:00:00.000Z"),
    });

    const getStory = createGetStory({ storyRepository: repo });
    const story = await getStory({
      storyId: "story-1",
      ownerAccountId: "acct-owner",
    });

    expect(story.id).toBe("story-1");
    expect(story.document.scenes[0]?.name).toBe("Scene entry");
  });

  it("throws StoryNotFoundError when the story does not exist", async () => {
    const getStory = createGetStory({
      storyRepository: new InMemoryStoryRepository(),
    });

    await expect(
      getStory({ storyId: "missing", ownerAccountId: "acct-owner" }),
    ).rejects.toBeInstanceOf(StoryNotFoundError);
  });

  it("throws StoryForbiddenError when another account owns the story", async () => {
    const repo = new InMemoryStoryRepository();
    repo.createSync({
      id: "story-1",
      ownerAccountId: "acct-other",
      title: "Untitled story",
      version: "1.0.0",
      document: createMinimalStoryDocument({ storyId: "story-1" }),
      createdAt: new Date("2026-12-08T20:00:00.000Z"),
      updatedAt: new Date("2026-12-08T20:00:00.000Z"),
    });

    const getStory = createGetStory({ storyRepository: repo });

    await expect(
      getStory({ storyId: "story-1", ownerAccountId: "acct-owner" }),
    ).rejects.toBeInstanceOf(StoryForbiddenError);
  });
});