import {
  defaultEntityAttributeDefinitions,
  emptyStoryLibraries,
  hasLegacyPlayPayload,
  isLiveSetConverted,
  migrateLiveSetBeatsOnLoad,
  parseStoryDocument,
  readListenerFollowPathEdgeId,
  readLiveSetBody,
  storyDocumentForExport,
  type StoryDocument,
} from "@storytime/schema";
import { describe, expect, it } from "vitest";

import {
  satisfySetPlayReadyForAllScenes,
  testStoryBeat,
  testStoryScene,
} from "./minimal-story-graph-factory.js";

const CONVERTED_AT = "2026-06-15T12:00:00.000Z";

function waitFollowDoc(): StoryDocument {
  const storyId = "story_wait_follow";
  const sceneId = `${storyId}_scene`;
  const entryId = `${storyId}_entry`;
  const waitHostId = `${storyId}_wait_host`;
  const targetId = `${storyId}_target`;
  const edgeEntryWait = `${storyId}_edge_in`;
  const edgeWaitTarget = `${storyId}_edge_follow`;

  return satisfySetPlayReadyForAllScenes({
    formatVersion: 1,
    id: storyId,
    title: "Wait follow",
    version: "1.0.0",
    entityAttributeDefinitions: defaultEntityAttributeDefinitions(),
    entry: { actId: `${storyId}_act`, sceneId, beatId: entryId },
    acts: [{ id: `${storyId}_act`, name: "Act", order: 1 }],
    scenes: [
      testStoryScene({
        id: sceneId,
        name: "Scene",
        entryBeatId: entryId,
        attachedSetIds: ["play_ready_stage"],
        activeSetId: "play_ready_stage",
        attachedCharacterIds: ["bob"],
        characterSetPlayStart: {
          bob: { play_ready_stage: { present: true } },
        },
      }),
    ],
    beats: [
      testStoryBeat({
        id: entryId,
        sceneId,
        kind: "narration",
        title: "Entry",
        body: { text: "Entry copy." },
      }),
      testStoryBeat({
        id: waitHostId,
        sceneId,
        kind: "narration",
        title: "Wait host",
        body: { text: "Wait for leave." },
        reactions: [
          {
            on: "characterLeftSet",
            when: { characterId: "bob", setId: "play_ready_stage" },
            do: [{ op: "followEdge", edgeId: edgeWaitTarget }],
          },
        ],
      }),
      testStoryBeat({
        id: targetId,
        sceneId,
        kind: "narration",
        title: "Target",
        body: { text: "You followed to the target." },
      }),
    ],
    edges: {
      actScene: [],
      sceneBeat: [],
      beat: [
        { id: edgeEntryWait, fromBeatId: entryId, toBeatId: waitHostId },
        { id: edgeWaitTarget, fromBeatId: waitHostId, toBeatId: targetId },
      ],
    },
    libraries: {
      ...emptyStoryLibraries(),
      characters: [{ id: "bob", name: "Bob" }],
      sets: [
        {
          id: "play_ready_stage",
          name: "Stage",
          locations: [{ id: "play_ready_spot", name: "Spot" }],
        },
      ],
    },
    randomEncounterAllowances: [],
  });
}

describe("migrateLiveSetBeatsOnLoad wait-follow conversion (W_B)", () => {
  it("creates a wait Live Set, retargets the follow edge, and completes migration", () => {
    const document = waitFollowDoc();
    delete document.authoringMeta;

    const migrated = migrateLiveSetBeatsOnLoad(document, CONVERTED_AT);
    expect(migrated.authoringMeta?.liveSetBeatsMigration?.status).toBe("complete");
    expect(hasLegacyPlayPayload(migrated)).toBe(false);
    expect(isLiveSetConverted(migrated)).toBe(true);

    const summary = migrated.authoringMeta?.liveSetBeatsMigration?.summary;
    expect(summary?.liveSetsCreated).toBeGreaterThanOrEqual(1);

    const waitHost = migrated.beats.find((beat) => beat.id === `${document.id}_wait_host`);
    expect(waitHost?.reactions).toBeUndefined();

    const waitLiveSet = migrated.beats.find(
      (beat) => beat.kind === "liveSet" && beat.title?.includes("wait"),
    );
    expect(waitLiveSet).toBeDefined();
    const listeners = readLiveSetBody(waitLiveSet!)?.listeners ?? [];
    expect(listeners).toHaveLength(1);
    expect(listeners[0]?.on).toBe("characterLeftSet");
    expect(listeners[0]?.when).toEqual({
      characterId: "bob",
      setId: "play_ready_stage",
    });
    const followEdgeId = readListenerFollowPathEdgeId(listeners[0]!);
    expect(followEdgeId).toBe(`${document.id}_edge_follow`);

    const followEdge = migrated.edges.beat.find((edge) => edge.id === followEdgeId);
    expect(followEdge?.fromBeatId).toBe(waitLiveSet?.id);
    expect(followEdge?.toBeatId).toBe(`${document.id}_target`);

    expect(
      migrated.edges.beat.some(
        (edge) =>
          edge.fromBeatId === `${document.id}_wait_host` && edge.toBeatId === waitLiveSet?.id,
      ),
    ).toBe(true);

    const exported = storyDocumentForExport(migrated);
    expect(exported).not.toHaveProperty("authoringMeta");
    expect(exported.beats.every((beat) => beat.reactions === undefined)).toBe(true);
  });

  it("converts the E2E migration-follow-wait fixture shape", () => {
    const storyId = "story_e2e_shape";
    const root = `story_${storyId.replace(/-/g, "_")}`;
    const actId = `${root}_act_1`;
    const sceneId = `${root}_scene_1`;
    const entryBeatId = `${root}_beat_entry`;
    const waitHostId = `${root}_beat_wait_host`;
    const targetBeatId = `${root}_beat_target`;
    const edgeEntryWait = `${root}_edge_entry_wait`;
    const edgeWaitTarget = `${root}_edge_wait_target`;

    const document = parseStoryDocument({
      formatVersion: 1,
      id: storyId,
      title: "Untitled story",
      version: "1.0.0",
      entry: { actId, sceneId, beatId: entryBeatId },
      acts: [{ id: actId, name: "Act 1", order: 1 }],
      scenes: [
        testStoryScene({
          id: sceneId,
          name: "Scene entry",
          entryBeatId: entryBeatId,
          attachedSetIds: ["play_ready_stage"],
          activeSetId: "play_ready_stage",
          attachedCharacterIds: ["bob"],
          characterSetPlayStart: {
            bob: { play_ready_stage: { present: true } },
          },
        }),
      ],
      beats: [
        testStoryBeat({
          id: entryBeatId,
          sceneId,
          kind: "narration",
          title: "Entry beat",
          body: { text: "Begin the wait-follow journey." },
        }),
        testStoryBeat({
          id: waitHostId,
          sceneId,
          kind: "narration",
          title: "Wait host",
          body: { text: "Waiting for Bob to leave the stage." },
          reactions: [
            {
              on: "characterLeftSet",
              when: { characterId: "bob", setId: "play_ready_stage" },
              do: [{ op: "followEdge", edgeId: edgeWaitTarget }],
            },
          ],
        }),
        testStoryBeat({
          id: targetBeatId,
          sceneId,
          kind: "narration",
          title: "Target beat",
          body: { text: "You followed to the target." },
        }),
      ],
      edges: {
        actScene: [],
        sceneBeat: [],
        beat: [
          { id: edgeEntryWait, fromBeatId: entryBeatId, toBeatId: waitHostId },
          { id: edgeWaitTarget, fromBeatId: waitHostId, toBeatId: targetBeatId },
        ],
      },
      libraries: {
        characters: [{ id: "bob", name: "Bob" }],
        sets: [
          {
            id: "play_ready_stage",
            name: "Stage",
            locations: [{ id: "play_ready_spot", name: "Spot" }],
          },
        ],
        attributes: [],
        objects: [],
        plotElements: [],
        locations: [],
        flags: [],
        assets: [],
      },
      randomEncounterAllowances: [],
      entityAttributeDefinitions: defaultEntityAttributeDefinitions(),
    });

    const migrated = migrateLiveSetBeatsOnLoad(document, CONVERTED_AT);
    expect(migrated.authoringMeta?.liveSetBeatsMigration?.status).toBe("complete");

    const waitLiveSet = migrated.beats.find((b) => b.kind === "liveSet");
    const followEdge = migrated.edges.beat.find((e) => e.toBeatId === targetBeatId);
    expect(followEdge?.fromBeatId).toBe(waitLiveSet?.id);
    expect(
      migrated.edges.beat.some(
        (e) => e.fromBeatId === waitHostId && e.toBeatId === waitLiveSet?.id,
      ),
    ).toBe(true);

    const parsed = parseStoryDocument(
      document as unknown as Record<string, unknown>,
      CONVERTED_AT,
    );
    expect(parsed.scenes[0]?.attachedCharacterIds).toContain("bob");
    expect(parsed.authoringMeta?.liveSetBeatsMigration?.status).toBe("complete");
  });

  it("still inserts Move beats ahead of hosts with follow-free enter reactions", () => {
    const document = waitFollowDoc();
    delete document.authoringMeta;
    const waitHost = document.beats.find((beat) => beat.id.endsWith("_wait_host"))!;
    waitHost.reactions = [
      {
        on: "beat.entered",
        do: [{ op: "enterSet", characterId: "bob", setId: "play_ready_stage" }],
      },
      {
        on: "characterLeftSet",
        when: { characterId: "bob", setId: "play_ready_stage" },
        do: [{ op: "followEdge", edgeId: `${document.id}_edge_follow` }],
      },
    ];

    const migrated = migrateLiveSetBeatsOnLoad(document, CONVERTED_AT);
    expect(migrated.authoringMeta?.liveSetBeatsMigration?.status).toBe("complete");
    expect(migrated.beats.some((beat) => beat.kind === "moveCharacter")).toBe(true);
    expect(migrated.beats.some((beat) => beat.kind === "liveSet")).toBe(true);
  });
});