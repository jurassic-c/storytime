import { describe, expect, it } from "vitest";

import type { StoryRecord } from "../domain/ports/story-repository.js";
import { createMinimalStoryDocument } from "../domain/story/minimal-story-graph-factory.js";
import { buildStoryCollectionDocument } from "./story-hypermedia.js";
import { createListOwnedStories } from "./list-owned-stories.js";
import { InMemoryStoryRepository } from "../adapters/persistence/in-memory/story-repository.js";

function seedStory(
  repo: InMemoryStoryRepository,
  ownerAccountId: string,
  overrides?: Partial<Pick<StoryRecord, "id" | "title" | "updatedAt">>,
): StoryRecord {
  const id = overrides?.id ?? `story-${Math.random()}`;
  const updatedAt = overrides?.updatedAt ?? new Date("2026-12-08T12:00:00.000Z");
  const document = createMinimalStoryDocument({ storyId: id });
  return repo.createSync({
    id,
    ownerAccountId,
    title: overrides?.title ?? "Untitled story",
    version: "1.0.0",
    document,
    createdAt: updatedAt,
    updatedAt,
  });
}

describe("ListOwnedStories", () => {
  it("returns stories owned by the account", async () => {
    const repo = new InMemoryStoryRepository();
    const ownerId = "acct-owner";
    seedStory(repo, ownerId, { id: "owned-1" });
    seedStory(repo, "acct-other", { id: "other-1" });

    const listOwnedStories = createListOwnedStories({ storyRepository: repo });
    const items = await listOwnedStories({ ownerAccountId: ownerId });

    expect(items.map((item) => item.id)).toEqual(["owned-1"]);
  });

  it("builds collection hypermedia with createStory and per-item self links", () => {
    const repo = new InMemoryStoryRepository();
    const story = seedStory(repo, "acct-1", {
      id: "story-1",
      updatedAt: new Date("2026-12-08T20:00:00.000Z"),
    });

    const document = buildStoryCollectionDocument("/api", [story]);

    expect(document.properties.count).toBe(1);
    expect(document.actions.map((action) => action.name)).toContain("createStory");
    const items = document.properties.items as Array<{
      id: string;
      links: Array<{ rel: string[]; href: string }>;
    }>;
    expect(items[0]?.links[0]).toEqual({
      rel: ["self"],
      href: "/api/stories/story-1",
    });
  });

  it("includes createStory when count is zero", () => {
    const document = buildStoryCollectionDocument("/api", []);

    expect(document.properties.count).toBe(0);
    expect(document.actions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "createStory", method: "POST" }),
      ]),
    );
  });
});