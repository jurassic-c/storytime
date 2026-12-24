import {
  emptyStoryLibraries,
  hasLegacyPlayPayload,
  isLiveSetConverted,
  migrateLiveSetBeatsOnLoad,
  MIGRATION_IMMEDIATE_ENTER_FOLLOW_CODE,
  MIGRATION_NEEDS_AUTHOR_CODE,
  MIGRATION_TIMER_ATTACHMENT_UNPROVEN_CODE,
  MIGRATION_UNSCOPED_EVENT_CODE,
  normalizeStoryDocumentForPersist,
  parseStoryDocument,
  parseStoryDocumentWithoutMigration,
  storyDocumentForExport,
  type StoryDocument,
} from "@storytime/schema";
import { describe, expect, it } from "vitest";

import {
  createMinimalStoryDocument,
  satisfySetPlayReadyForAllScenes,
  testStoryBeat,
  testStoryScene,
} from "./minimal-story-graph-factory.js";
import { storyValidationService } from "./story-validation-service.js";
import { isStoryPlayReady } from "./story-play-ready.js";

const CONVERTED_AT = "2026-06-15T12:00:00.000Z";

function baseDoc(): StoryDocument {
  const beatId = "entry";
  const sceneId = "scene";
  return {
    formatVersion: 1,
    id: "story_ls_disc",
    title: "Discriminator",
    version: "1.0.0",
    entry: { actId: "act", sceneId, beatId },
    acts: [{ id: "act", name: "Act", order: 1 }],
    scenes: [testStoryScene({ id: sceneId, name: "Scene", entryBeatId: beatId })],
    beats: [
      testStoryBeat({
        id: beatId,
        sceneId,
        kind: "narration",
        title: "Entry",
        body: { text: "Hi" },
      }),
    ],
    edges: { actScene: [], sceneBeat: [], beat: [] },
    libraries: emptyStoryLibraries(),
    randomEncounterAllowances: [],
    entityAttributeDefinitions: createMinimalStoryDocument({
      storyId: "story_ls_disc",
    }).entityAttributeDefinitions,
  };
}

describe("isLiveSetConverted", () => {
  it("is true when migration status is complete and no legacy play payload", () => {
    const document = parseStoryDocumentWithoutMigration({
      ...baseDoc(),
      authoringMeta: {
        liveSetBeatsMigration: {
          convertedAt: CONVERTED_AT,
          status: "complete",
          summary: {
            moveBeatsCreated: 0,
            timerBeatsCreated: 0,
            liveSetsCreated: 0,
            reactionsMapped: 0,
            skipped: 0,
          },
          leftovers: [],
        },
      },
    });
    expect(isLiveSetConverted(document)).toBe(true);
  });

  it("is false when status is needs_author", () => {
    const document = parseStoryDocumentWithoutMigration({
      ...baseDoc(),
      authoringMeta: {
        liveSetBeatsMigration: {
          convertedAt: CONVERTED_AT,
          status: "needs_author",
          summary: {
            moveBeatsCreated: 0,
            timerBeatsCreated: 0,
            liveSetsCreated: 0,
            reactionsMapped: 0,
            skipped: 0,
          },
          leftovers: [],
        },
      },
    });
    expect(isLiveSetConverted(document)).toBe(false);
  });

  it("is false when legacy reactions remain", () => {
    const document = parseStoryDocumentWithoutMigration(baseDoc());
    document.beats[0]!.reactions = [{ on: "beat.entered", do: [{ op: "revealContinue" }] }];
    document.authoringMeta = {
      liveSetBeatsMigration: {
        convertedAt: CONVERTED_AT,
        status: "complete",
        summary: {
          moveBeatsCreated: 0,
          timerBeatsCreated: 0,
          liveSetsCreated: 0,
          reactionsMapped: 0,
          skipped: 0,
        },
        leftovers: [],
      },
    };
    expect(isLiveSetConverted(document)).toBe(false);
  });

  it("is true via graduation when narration has showContinue without complete stamp", () => {
    const document = baseDoc();
    document.beats[0]!.body = { text: "Wait", showContinue: true };
    expect(isLiveSetConverted(document)).toBe(true);
  });
});

describe("migrateLiveSetBeatsOnLoad", () => {
  it("classifies reaction-free unstamped docs as legacy_pacing", () => {
    const raw = baseDoc();
    delete raw.authoringMeta;
    const migrated = migrateLiveSetBeatsOnLoad(raw, CONVERTED_AT);
    expect(migrated.authoringMeta?.liveSetBeatsMigration?.status).toBe("legacy_pacing");
    expect(isLiveSetConverted(migrated)).toBe(false);
  });

  function moveDoc(id: string): StoryDocument {
    const document = satisfySetPlayReadyForAllScenes({ ...baseDoc(), id });
    delete document.authoringMeta;
    document.beats[0]!.body = { text: "Hello" };
    document.beats[0]!.reactions = [
      {
        on: "beat.entered",
        do: [{ op: "enterSet", characterId: "bob", setId: "play_ready_stage" }],
      },
    ];
    return document;
  }

  it("inserts a Move beat ahead of the narration host and keeps the narration text", () => {
    const document = moveDoc("story_convert_move");
    document.edges.sceneBeat = [{ id: "sb", fromSceneId: "scene", toBeatId: "entry" }];

    const migrated = migrateLiveSetBeatsOnLoad(document, CONVERTED_AT);
    const host = migrated.beats.find((item) => item.id === "entry");
    expect(host?.kind).toBe("narration");
    expect((host?.body as { text: string }).text).toBe("Hello");

    const move = migrated.beats.find((item) => item.kind === "moveCharacter");
    expect(move?.sceneId).toBe("scene");
    expect((move?.body as { steps: unknown[] }).steps).toEqual([
      { op: "enterSet", characterId: "bob", setId: "play_ready_stage" },
    ]);
    expect(migrated.entry.beatId).toBe(move?.id);
    expect(migrated.scenes[0]?.entryBeatId).toBe(move?.id);
    expect(migrated.edges.sceneBeat[0]?.toBeatId).toBe(move?.id);
    expect(
      migrated.edges.beat.some((e) => e.fromBeatId === move?.id && e.toBeatId === "entry"),
    ).toBe(true);

    expect(hasLegacyPlayPayload(migrated)).toBe(false);
    const meta = migrated.authoringMeta?.liveSetBeatsMigration;
    expect(meta?.status).toBe("complete");
    expect(meta?.convertedAt).toBe(CONVERTED_AT);
    expect(meta?.summary.moveBeatsCreated).toBe(1);
    expect(isLiveSetConverted(migrated)).toBe(true);

    const exported = storyDocumentForExport(migrated);
    expect(exported).not.toHaveProperty("authoringMeta");
    expect(exported.beats.every((item) => item.reactions === undefined)).toBe(true);
  });

  it("retargets incoming beat edges onto the inserted Move beat", () => {
    const document = moveDoc("story_convert_incoming");
    document.beats.unshift(
      testStoryBeat({
        id: "intro",
        sceneId: "scene",
        kind: "narration",
        title: "Intro",
        body: { text: "Intro" },
      }),
    );
    document.scenes[0]!.entryBeatId = "intro";
    document.entry.beatId = "intro";
    document.edges.beat = [{ id: "e1", fromBeatId: "intro", toBeatId: "entry" }];

    const migrated = migrateLiveSetBeatsOnLoad(document, CONVERTED_AT);
    const move = migrated.beats.find((item) => item.kind === "moveCharacter");
    expect(migrated.entry.beatId).toBe("intro");
    expect(migrated.edges.beat.find((e) => e.id === "e1")?.toBeatId).toBe(move?.id);
  });

  it("keeps revealContinue alongside moves in a mixed reaction", () => {
    const document = moveDoc("story_convert_mixed");
    document.beats[0]!.reactions = [
      {
        on: "beat.entered",
        do: [
          { op: "enterSet", characterId: "bob", setId: "play_ready_stage" },
          { op: "revealContinue" },
        ],
      },
    ];

    const migrated = migrateLiveSetBeatsOnLoad(document, CONVERTED_AT);
    const host = migrated.beats.find((item) => item.id === "entry");
    expect((host?.body as { showContinue?: boolean }).showContinue).toBe(true);
    expect(migrated.beats.some((item) => item.kind === "moveCharacter")).toBe(true);
    expect(migrated.authoringMeta?.liveSetBeatsMigration?.status).toBe("complete");
  });

  it("never reports Live Set hubs it did not persist", () => {
    const migrated = migrateLiveSetBeatsOnLoad(moveDoc("story_no_hub"), CONVERTED_AT);
    const summary = migrated.authoringMeta?.liveSetBeatsMigration?.summary;
    expect(summary?.liveSetsCreated).toBe(migrated.beats.filter((b) => b.kind === "liveSet").length);
  });

  it.each([
    [
      "move reaction on timer.completed",
      [{ on: "timer.completed", do: [{ op: "enterSet", characterId: "bob", setId: "s" }] }],
      MIGRATION_NEEDS_AUTHOR_CODE,
    ],
    [
      "startTimer without attachments",
      [{ on: "beat.entered", do: [{ op: "startTimer", attachmentId: "t" }] }],
      MIGRATION_NEEDS_AUTHOR_CODE,
    ],
    [
      "move reaction with a when filter",
      [
        {
          on: "beat.entered",
          when: { characterId: "bob" },
          do: [{ op: "enterSet", characterId: "bob", setId: "s" }],
        },
      ],
      MIGRATION_UNSCOPED_EVENT_CODE,
    ],
  ])("routes %s to needs_author and keeps legacy bytes", (_name, reactions, expectedCode) => {
    const document = moveDoc("story_unconvertible");
    document.beats[0]!.reactions = reactions as StoryDocument["beats"][number]["reactions"];
    const before = JSON.stringify(document.beats);

    const migrated = migrateLiveSetBeatsOnLoad(document, CONVERTED_AT);
    const meta = migrated.authoringMeta?.liveSetBeatsMigration;
    expect(meta?.status).toBe("needs_author");
    expect(meta?.leftovers[0]?.code).toBe(expectedCode);
    expect(meta?.leftovers[0]?.beatId).toBe("entry");
    expect(JSON.stringify(migrated.beats)).toBe(before);
  });

  it("keeps convertedAt stable for unconverted documents across repeated loads", () => {
    const document = baseDoc();
    delete document.authoringMeta;
    const first = migrateLiveSetBeatsOnLoad(document, CONVERTED_AT);
    const second = migrateLiveSetBeatsOnLoad(first, "2030-01-01T00:00:00.000Z");
    expect(second.authoringMeta?.liveSetBeatsMigration?.convertedAt).toBe(CONVERTED_AT);

    const blocked = moveDoc("story_blocked");
    blocked.beats[0]!.reactions = [{ on: "beat.entered", do: [{ op: "followEdge", edgeId: "x" }] }];
    const b1 = migrateLiveSetBeatsOnLoad(blocked, CONVERTED_AT);
    const b2 = migrateLiveSetBeatsOnLoad(b1, "2030-01-01T00:00:00.000Z");
    expect(b2.authoringMeta?.liveSetBeatsMigration?.convertedAt).toBe(CONVERTED_AT);
  });

  it("flags followEdge stories as needs_author without mutating legacy payloads", () => {
    const document = satisfySetPlayReadyForAllScenes(
      createMinimalStoryDocument({
        storyId: "story_follow_edge",
        stampLiveSetMigration: false,
      }),
    );
    delete document.authoringMeta;
    document.beats[0]!.reactions = [
      {
        on: "beat.entered",
        do: [{ op: "followEdge", edgeId: "edge_missing" }],
      },
    ];
    const originalJson = JSON.stringify(document);

    const migrated = migrateLiveSetBeatsOnLoad(document, CONVERTED_AT);
    expect(migrated.authoringMeta?.liveSetBeatsMigration?.status).toBe("needs_author");
    expect(migrated.authoringMeta?.liveSetBeatsMigration?.leftovers[0]?.code).toBe(
      MIGRATION_IMMEDIATE_ENTER_FOLLOW_CODE,
    );
    expect(hasLegacyPlayPayload(migrated)).toBe(true);
    expect(JSON.stringify(migrated)).toContain("followEdge");

    const validation = storyValidationService.validate(migrated);
    expect(isStoryPlayReady(validation, migrated)).toBe(false);
    expect(
      validation.errors.some(
        (issue) => issue.code === MIGRATION_IMMEDIATE_ENTER_FOLLOW_CODE,
      ),
    ).toBe(true);

    const reloaded = JSON.parse(originalJson) as StoryDocument;
    expect(reloaded.beats[0]?.reactions?.[0]?.do[0]).toEqual({
      op: "followEdge",
      edgeId: "edge_missing",
    });
  });

  it("flags attachment stories as needs_author", () => {
    const document = baseDoc();
    delete document.authoringMeta;
    document.beats[0]!.body = {
      text: "Timer host",
      attachments: [{ id: "timer_1", kind: "timer", durationMs: 1000 }],
    };

    const migrated = migrateLiveSetBeatsOnLoad(document, CONVERTED_AT);
    expect(migrated.authoringMeta?.liveSetBeatsMigration?.status).toBe("needs_author");
    expect(
      migrated.authoringMeta?.liveSetBeatsMigration?.leftovers.some(
        (item) => item.code === MIGRATION_TIMER_ATTACHMENT_UNPROVEN_CODE,
      ),
    ).toBe(true);
  });

  it("emits REACTIONS_ON_NON_LIVE_SET when reactions remain on a converted document", () => {
    const document = parseStoryDocumentWithoutMigration(baseDoc());
    document.authoringMeta = {
      liveSetBeatsMigration: {
        convertedAt: CONVERTED_AT,
        status: "complete",
        summary: {
          moveBeatsCreated: 0,
          timerBeatsCreated: 0,
          liveSetsCreated: 0,
          reactionsMapped: 0,
          skipped: 0,
        },
        leftovers: [],
      },
    };
    document.beats[0]!.reactions = [{ on: "beat.entered", do: [{ op: "revealContinue" }] }];

    const validation = storyValidationService.validate(document);
    expect(
      validation.errors.some((issue) => issue.code === "REACTIONS_ON_NON_LIVE_SET"),
    ).toBe(true);
  });
});

describe("parseStoryDocument persist snapshot", () => {
  it("retains authoringMeta on persist normalize but not on export snapshot", () => {
    const raw = satisfySetPlayReadyForAllScenes({
      ...baseDoc(),
      id: "story_export",
    });
    delete raw.authoringMeta;
    raw.beats[0]!.reactions = [
      {
        on: "beat.entered",
        do: [{ op: "enterSet", characterId: "bob", setId: "play_ready_stage" }],
      },
    ];

    const parsed = parseStoryDocument(raw);
    const persisted = normalizeStoryDocumentForPersist(
      parsed as unknown as Record<string, unknown>,
    ) as StoryDocument;
    expect(persisted.authoringMeta?.liveSetBeatsMigration?.status).toBe("complete");

    const exported = storyDocumentForExport(parsed);
    expect(exported).not.toHaveProperty("authoringMeta");
    expect(exported.beats[0]?.kind).toBe("moveCharacter");
  });
});