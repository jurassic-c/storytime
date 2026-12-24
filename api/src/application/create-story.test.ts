import { describe, expect, it } from "vitest";

import { InMemoryStoryRepository } from "../adapters/persistence/in-memory/story-repository.js";
import type { IdGenerator } from "../domain/ports/id-generator.js";
import type { Clock } from "../domain/ports/clock.js";
import { structuralEntityId } from "../domain/story/minimal-story-graph-factory.js";
import { isStoryPlayReady } from "../domain/story/story-play-ready.js";
import { storyValidationService } from "../domain/story/story-validation-service.js";
import { createCreateStory } from "./create-story.js";

class FixedIdGenerator implements IdGenerator {
  constructor(private readonly ids: string[]) {}
  private index = 0;

  generateId(): string {
    const id = this.ids[this.index] ?? `generated-${this.index}`;
    this.index += 1;
    return id;
  }
}

class FixedClock implements Clock {
  constructor(private readonly nowValue: Date) {}
  now(): Date {
    return this.nowValue;
  }
}

describe("CreateStory", () => {
  it("persists a minimal owned story document", async () => {
    const repo = new InMemoryStoryRepository();
    const now = new Date("2026-12-08T20:00:00.000Z");
    const createStory = createCreateStory({
      storyRepository: repo,
      idGenerator: new FixedIdGenerator(["story-new"]),
      clock: new FixedClock(now),
    });

    const story = await createStory({
      ownerAccountId: "acct-1",
    });

    expect(story.id).toBe("story-new");
    expect(story.ownerAccountId).toBe("acct-1");
    expect(story.title).toBe("Untitled story");
    expect(story.document.entry.beatId).toBeTruthy();
    expect(story.document.edges.beat).toEqual([]);
    const defaultSetId = structuralEntityId("story-new", "set_1");
    expect(story.document.libraries.sets).toEqual([
      {
        id: defaultSetId,
        name: "New set",
        identity: { idOverride: false },
        locations: [],
      },
    ]);
    expect(story.document.scenes).toHaveLength(1);
    expect(story.document.scenes[0]?.attachedSetIds).toEqual([defaultSetId]);
    expect(story.document.scenes[0]?.activeSetId).toBe(defaultSetId);
    expect(story.createdAt).toEqual(now);
    expect(story.updatedAt).toEqual(now);
    expect(story.document.authoringMeta?.liveSetBeatsMigration?.status).toBe(
      "complete",
    );
    expect(story.document.authoringMeta?.liveSetBeatsMigration?.convertedAt).toBe(
      now.toISOString(),
    );
    expect(isStoryPlayReady(storyValidationService.validate(story.document))).toBe(
      true,
    );
  });
});