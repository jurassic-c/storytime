import { createCompleteLiveSetBeatsMigrationStamp } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { createMinimalStoryDocument, testStoryBeat } from "./minimal-story-graph-factory.js";
import {
  LIVE_SET_MULTI_FOLLOW_ENUMERATION_CAP,
  validateLiveSetMultiFollowConflicts,
} from "./live-set-multi-follow-static-validation.js";
import { isStoryPlayReady } from "./story-play-ready.js";
import { storyValidationService } from "./story-validation-service.js";

function listenerGraph(edgeId: string) {
  return {
    nodes: [
      { id: "n_evt", type: "event" },
      { id: "n_fp", type: "followPath", edgeId },
    ],
    edges: [{ id: "e1", source: "n_evt", target: "n_fp" }],
  };
}

function twoHubConflictBase() {
  const document = createMinimalStoryDocument({ storyId: "story_ls_multi_static" });
  const sceneId = document.entry.sceneId;
  const entryBeatId = document.entry.beatId;
  const hubA = "hub_a";
  const hubB = "hub_b";
  const edgeA = "edge_a";
  const edgeB = "edge_b";

  document.beats.push(
    testStoryBeat({
      id: hubA,
      sceneId,
      kind: "liveSet",
      title: "Bar floor",
      body: {
        listeners: [
          {
            id: "lst_a",
            on: "beat.entered",
            when: { beatId: entryBeatId },
            graph: listenerGraph(edgeA),
          },
        ],
      },
    }),
    testStoryBeat({
      id: hubB,
      sceneId,
      kind: "liveSet",
      title: "Back room",
      body: {
        listeners: [
          {
            id: "lst_b",
            on: "beat.entered",
            when: { beatId: entryBeatId },
            graph: listenerGraph(edgeB),
          },
        ],
      },
    }),
    testStoryBeat({ id: "target_a", sceneId, kind: "narration", title: "A", body: { text: "A" } }),
    testStoryBeat({ id: "target_b", sceneId, kind: "narration", title: "B", body: { text: "B" } }),
  );
  document.edges.beat.push(
    { id: edgeA, fromBeatId: hubA, toBeatId: "target_a", kind: "default" },
    { id: edgeB, fromBeatId: hubB, toBeatId: "target_b", kind: "default" },
  );
  document.authoringMeta = {
    liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
      "2026-01-01T00:00:00.000Z",
    ),
  };
  return { document, hubA, hubB };
}

describe("validateLiveSetMultiFollowConflicts", () => {
  it("reports LIVE_SET_MULTI_FOLLOW_CONFLICT when two Live Sets would follow on the same beat.entered", () => {
    const { document, hubA, hubB } = twoHubConflictBase();
    const issues = validateLiveSetMultiFollowConflicts(document);
    expect(issues).toEqual([
      expect.objectContaining({
        code: "LIVE_SET_MULTI_FOLLOW_CONFLICT",
        beatId: hubA,
        relatedBeatId: hubB,
        message: expect.stringMatching(/would both follow a path on beat enters/i),
      }),
    ]);
  });

  it("does not report conflict when state conditions are provably disjoint on the same event", () => {
    const { document, hubA, hubB } = twoHubConflictBase();
    const hubABeat = document.beats.find((beat) => beat.id === hubA)!;
    const hubBBeat = document.beats.find((beat) => beat.id === hubB)!;
    hubABeat.body = {
      listeners: [
        {
          id: "lst_a",
          on: "beat.entered",
          when: { beatId: document.entry.beatId },
          stateCondition: { op: "eq", source: "flag", key: "phase", value: 1 },
          graph: listenerGraph("edge_a"),
        },
      ],
    };
    hubBBeat.body = {
      listeners: [
        {
          id: "lst_b",
          on: "beat.entered",
          when: { beatId: document.entry.beatId },
          stateCondition: { op: "eq", source: "flag", key: "phase", value: 2 },
          graph: listenerGraph("edge_b"),
        },
      ],
    };
    expect(validateLiveSetMultiFollowConflicts(document)).toHaveLength(0);
  });

  it("reports a conservative conflict when payload enumeration exceeds the cap", () => {
    const document = createMinimalStoryDocument({ storyId: "story_ls_cap" });
    const sceneId = document.entry.sceneId;
    const scene = document.scenes.find((item) => item.id === sceneId)!;
    const setId = "main_set";
    scene.attachedSetIds = [setId];
    scene.attachedCharacterIds = Array.from({ length: 30 }, (_, index) => `char_${index}`);
    document.libraries.sets = [
      {
        id: setId,
        name: "Main",
        locations: Array.from({ length: 30 }, (_, index) => ({
          id: `loc_${index}`,
          name: `Loc ${index}`,
        })),
      },
    ];

    const hubA = "hub_a";
    const hubB = "hub_b";
    document.beats.push(
      testStoryBeat({
        id: hubA,
        sceneId,
        kind: "liveSet",
        title: "Hub A",
        body: {
          listeners: [
            {
              id: "lst_a",
              on: "characterEnteredSetLocation",
              graph: listenerGraph("edge_a"),
            },
          ],
        },
      }),
      testStoryBeat({
        id: hubB,
        sceneId,
        kind: "liveSet",
        title: "Hub B",
        body: {
          listeners: [
            {
              id: "lst_b",
              on: "characterEnteredSetLocation",
              graph: listenerGraph("edge_b"),
            },
          ],
        },
      }),
      testStoryBeat({ id: "target_a", sceneId, kind: "narration", title: "A", body: { text: "A" } }),
      testStoryBeat({ id: "target_b", sceneId, kind: "narration", title: "B", body: { text: "B" } }),
    );
    document.edges.beat.push(
      { id: "edge_a", fromBeatId: hubA, toBeatId: "target_a", kind: "default" },
      { id: "edge_b", fromBeatId: hubB, toBeatId: "target_b", kind: "default" },
    );
    document.authoringMeta = {
      liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
        "2026-01-01T00:00:00.000Z",
      ),
    };

    expect(LIVE_SET_MULTI_FOLLOW_ENUMERATION_CAP).toBe(500);
    const issues = validateLiveSetMultiFollowConflicts(document);
    expect(issues).toEqual([
      expect.objectContaining({
        code: "LIVE_SET_MULTI_FOLLOW_CONFLICT",
        message: expect.stringMatching(/cannot prove disjoint/i),
      }),
    ]);
  });

  it("blocks play-ready through storyValidationService", () => {
    const { document } = twoHubConflictBase();
    const validation = storyValidationService.validate(document);
    expect(isStoryPlayReady(validation)).toBe(false);
    expect(validation.errors.some((issue) => issue.code === "LIVE_SET_MULTI_FOLLOW_CONFLICT")).toBe(
      true,
    );
  });
});