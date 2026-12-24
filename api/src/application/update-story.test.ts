import { emptyStoryLibraries, type StoryDocument } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { InMemoryStoryRepository } from "../adapters/persistence/in-memory/story-repository.js";
import { renameEntityId } from "../domain/story/entity-id-rename.js";
import { validateSceneEntityIds } from "../domain/story/entity-scene-id-validation.js";
import {
  createMinimalStoryDocument,
  satisfySetPlayReadyForAllScenes,
  testStoryBeat,
  testStoryScene,
} from "../domain/story/minimal-story-graph-factory.js";
import type { Clock } from "../domain/ports/clock.js";
import { StoryForbiddenError } from "./get-story.js";
import { InvalidStoryDocumentError, createUpdateStory } from "./update-story.js";

class FixedClock implements Clock {
  constructor(private readonly nowValue: Date) {}
  now(): Date {
    return this.nowValue;
  }
}

describe("UpdateStory", () => {
  it("persists title and document for the owner", async () => {
    const repo = new InMemoryStoryRepository();
    const createdAt = new Date("2026-12-08T20:00:00.000Z");
    const updatedAt = new Date("2026-12-08T21:00:00.000Z");
    const document = createMinimalStoryDocument({ storyId: "story-save" });
    repo.createSync({
      id: "story-save",
      ownerAccountId: "acct-1",
      title: document.title,
      version: document.version,
      document,
      createdAt,
      updatedAt: createdAt,
    });

    const updateStory = createUpdateStory({
      storyRepository: repo,
      clock: new FixedClock(updatedAt),
    });

    const nextDocument = {
      ...document,
      title: "Moonlit Crossing",
    };
    const saved = await updateStory({
      storyId: "story-save",
      ownerAccountId: "acct-1",
      title: "Moonlit Crossing",
      document: nextDocument,
    });

    expect(saved.title).toBe("Moonlit Crossing");
    expect(saved.document.title).toBe("Moonlit Crossing");
    expect(saved.updatedAt).toEqual(updatedAt);
    expect(saved.version).toBe("1.0.0");
  });

  it("rejects updates from a non-owner", async () => {
    const repo = new InMemoryStoryRepository();
    const now = new Date("2026-12-08T20:00:00.000Z");
    const document = createMinimalStoryDocument({ storyId: "story-owned" });
    repo.createSync({
      id: "story-owned",
      ownerAccountId: "acct-1",
      title: document.title,
      version: document.version,
      document,
      createdAt: now,
      updatedAt: now,
    });

    const updateStory = createUpdateStory({
      storyRepository: repo,
      clock: new FixedClock(now),
    });

    await expect(
      updateStory({
        storyId: "story-owned",
        ownerAccountId: "acct-other",
        document,
      }),
    ).rejects.toBeInstanceOf(StoryForbiddenError);
  });

  it("accepts legacy title-only scene payload via parseStoryDocument", async () => {
    const repo = new InMemoryStoryRepository();
    const now = new Date("2026-12-08T20:00:00.000Z");
    const document = createMinimalStoryDocument({ storyId: "story-legacy" });
    repo.createSync({
      id: "story-legacy",
      ownerAccountId: "acct-1",
      title: document.title,
      version: document.version,
      document,
      createdAt: now,
      updatedAt: now,
    });

    const updateStory = createUpdateStory({
      storyRepository: repo,
      clock: new FixedClock(now),
    });

    const legacyPayload = {
      ...document,
      scenes: [
        {
          id: document.scenes[0]!.id,
          title: "Harbor Watch",
          entryBeatId: document.entry.beatId,
        },
      ],
    };
    delete (legacyPayload.scenes[0] as { name?: string }).name;

    const saved = await updateStory({
      storyId: "story-legacy",
      ownerAccountId: "acct-1",
      document: legacyPayload,
    });

    expect(saved.document.scenes[0]?.name).toBe("Harbor Watch");
    expect(saved.document.scenes[0]).not.toHaveProperty("title");
  });

  it("persists a coherent document after entry scene id rename via cascade", async () => {
    const repo = new InMemoryStoryRepository();
    const now = new Date("2026-12-08T20:00:00.000Z");
    const document = createMinimalStoryDocument({ storyId: "story-scene-rename" });
    repo.createSync({
      id: "story-scene-rename",
      ownerAccountId: "acct-1",
      title: document.title,
      version: document.version,
      document,
      createdAt: now,
      updatedAt: now,
    });

    const updateStory = createUpdateStory({
      storyRepository: repo,
      clock: new FixedClock(now),
    });

    const oldSceneId = document.entry.sceneId;
    const renamed = renameEntityId(document, "scene", oldSceneId, "opening_dock");
    expect(validateSceneEntityIds(renamed)).toEqual([]);

    const saved = await updateStory({
      storyId: "story-scene-rename",
      ownerAccountId: "acct-1",
      document: renamed,
    });

    expect(saved.document.entry.sceneId).toBe("opening_dock");
    expect(saved.document.scenes[0]?.id).toBe("opening_dock");
    expect(saved.document.edges.actScene[0]?.toSceneId).toBe("opening_dock");
  });

  it("bumps story version on first successful Live Set convert", async () => {
    const repo = new InMemoryStoryRepository();
    const now = new Date("2026-06-15T12:00:00.000Z");
    const legacyBase = createMinimalStoryDocument({
      storyId: "story_migrate",
      stampLiveSetMigration: false,
      title: "Migrate me",
    });
    const entryBeat = legacyBase.beats[0]!;
    entryBeat.body = { text: "Hello" };
    entryBeat.reactions = [
      {
        on: "beat.entered",
        do: [{ op: "enterSet", characterId: "bob", setId: "play_ready_stage" }],
      },
    ];
    const legacy: StoryDocument = satisfySetPlayReadyForAllScenes(legacyBase);
  delete legacy.authoringMeta;

    repo.createSync({
      id: "story_migrate",
      ownerAccountId: "acct-1",
      title: legacy.title,
      version: legacy.version,
      document: legacy,
      createdAt: now,
      updatedAt: now,
    });

    const updateStory = createUpdateStory({
      storyRepository: repo,
      clock: new FixedClock(now),
    });

    const saved = await updateStory({
      storyId: "story_migrate",
      ownerAccountId: "acct-1",
      document: legacy,
    });

    expect(saved.document.version).toBe("1.1.0");
    expect(saved.version).toBe("1.1.0");
    expect(saved.document.authoringMeta?.liveSetBeatsMigration?.status).toBe("complete");
    expect(saved.document.beats.some((b) => b.kind === "moveCharacter")).toBe(true);
    expect(saved.document.beats.some((b) => b.kind === "narration")).toBe(true);
  });

  it("bumps the version when the editor PUTs back the already-migrated GET document", async () => {
    const repo = new InMemoryStoryRepository();
    const now = new Date("2026-06-15T12:00:00.000Z");
    const legacy = satisfySetPlayReadyForAllScenes(
      createMinimalStoryDocument({ storyId: "story_roundtrip", stampLiveSetMigration: false }),
    );
    delete legacy.authoringMeta;
    legacy.beats[0]!.reactions = [
      {
        on: "beat.entered",
        do: [{ op: "enterSet", characterId: "bob", setId: "play_ready_stage" }],
      },
    ];
    repo.createSync({
      id: "story_roundtrip",
      ownerAccountId: "acct-1",
      title: legacy.title,
      version: legacy.version,
      document: legacy,
      createdAt: now,
      updatedAt: now,
    });
    const updateStory = createUpdateStory({ storyRepository: repo, clock: new FixedClock(now) });

    const loaded = await repo.findById("story_roundtrip");
    expect(loaded?.document.authoringMeta?.liveSetBeatsMigration?.status).toBe("complete");
    expect(loaded?.liveSetMigrationPending).toBe(true);

    const saved = await updateStory({
      storyId: "story_roundtrip",
      ownerAccountId: "acct-1",
      document: loaded!.document,
    });
    expect(saved.document.version).toBe("1.1.0");

    const again = await updateStory({
      storyId: "story_roundtrip",
      ownerAccountId: "acct-1",
      document: saved.document,
    });
    expect(again.document.version).toBe("1.1.0");
  });

  it("saves a pre-upgrade legacy_pacing story from a GET document without any opt-out", async () => {
    const repo = new InMemoryStoryRepository();
    const created = new Date("2026-06-15T12:00:00.000Z");
    const document = createMinimalStoryDocument({
      storyId: "story_legacy_save",
      stampLiveSetMigration: false,
    });
    delete document.authoringMeta;
    repo.createSync({
      id: "story_legacy_save",
      ownerAccountId: "acct-1",
      title: document.title,
      version: document.version,
      document,
      createdAt: created,
      updatedAt: created,
    });
    const updateStory = createUpdateStory({
      storyRepository: repo,
      clock: new FixedClock(new Date("2026-07-01T00:00:00.000Z")),
    });

    const first = await repo.findById("story_legacy_save");
    const second = await repo.findById("story_legacy_save");
    expect(first?.document.authoringMeta?.liveSetBeatsMigration?.status).toBe("legacy_pacing");
    expect(first?.document.authoringMeta?.liveSetBeatsMigration?.convertedAt).toBe(
      created.toISOString(),
    );
    expect(second?.document).toEqual(first?.document);

    const saved = await updateStory({
      storyId: "story_legacy_save",
      ownerAccountId: "acct-1",
      title: "Renamed",
      document: { ...first!.document, title: "Renamed" },
    });
    expect(saved.title).toBe("Renamed");
    expect(saved.document.authoringMeta?.liveSetBeatsMigration?.status).toBe("legacy_pacing");
    expect(saved.document.version).toBe(document.version);
  });

  it("stamps convertedAt from the injected clock", async () => {
    const repo = new InMemoryStoryRepository();
    const created = new Date("2026-06-15T12:00:00.000Z");
    const clockNow = new Date("2026-08-01T09:30:00.000Z");
    const legacy = satisfySetPlayReadyForAllScenes(
      createMinimalStoryDocument({ storyId: "story_clock", stampLiveSetMigration: false }),
    );
    delete legacy.authoringMeta;
    legacy.beats[0]!.reactions = [
      {
        on: "beat.entered",
        do: [{ op: "enterSet", characterId: "bob", setId: "play_ready_stage" }],
      },
    ];
    repo.createSync({
      id: "story_clock",
      ownerAccountId: "acct-1",
      title: legacy.title,
      version: legacy.version,
      document: legacy,
      createdAt: created,
      updatedAt: created,
    });
    const updateStory = createUpdateStory({ storyRepository: repo, clock: new FixedClock(clockNow) });
    const saved = await updateStory({
      storyId: "story_clock",
      ownerAccountId: "acct-1",
      document: legacy,
    });
    expect(saved.document.authoringMeta?.liveSetBeatsMigration?.convertedAt).toBe(
      clockNow.toISOString(),
    );
  });
});
