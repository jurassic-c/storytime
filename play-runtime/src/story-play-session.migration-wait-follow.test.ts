import { migrateLiveSetBeatsOnLoad } from "../../schema/src/live-set-beats-migration.js";
import type { StoryDocument } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { StoryPlaySession } from "./story-play-session.js";

function legacyWaitFollowDocument(): StoryDocument {
  const storyId = "story_pr_wait_follow";
  const sceneId = `${storyId}_scene`;
  const entryId = `${storyId}_entry`;
  const waitHostId = `${storyId}_wait`;
  const targetId = `${storyId}_target`;
  const edgeEntryWait = `${storyId}_edge_in`;
  const edgeWaitTarget = `${storyId}_edge_follow`;

  return {
    formatVersion: 1,
    id: storyId,
    title: "Wait follow",
    version: "1.0.0",
    entry: { actId: `${storyId}_act`, sceneId, beatId: entryId },
    acts: [{ id: `${storyId}_act`, title: "Act", order: 1 }],
    scenes: [
      {
        id: sceneId,
        title: "Scene",
        entryBeatId: entryId,
        attachedSetIds: ["stage_set"],
        activeSetId: "stage_set",
        attachedCharacterIds: ["bob"],
        characterSetPlayStart: {
          bob: { stage_set: { present: true } },
        },
      },
    ],
    beats: [
      {
        id: entryId,
        sceneId,
        kind: "narration",
        title: "Entry",
        body: { text: "Start." },
      },
      {
        id: waitHostId,
        sceneId,
        kind: "narration",
        title: "Wait host",
        body: { text: "Wait." },
        reactions: [
          {
            on: "characterLeftSet",
            when: { characterId: "bob", setId: "stage_set" },
            do: [{ op: "followEdge", edgeId: edgeWaitTarget }],
          },
        ],
      },
      {
        id: targetId,
        sceneId,
        kind: "narration",
        title: "Target",
        body: { text: "You followed to the target." },
      },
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
      characters: [{ id: "bob", name: "Bob" }],
      sets: [
        {
          id: "stage_set",
          name: "Stage",
          locations: [{ id: "spot", name: "Spot" }],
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
  };
}

describe("StoryPlaySession migration wait-follow parity", () => {
  it("converted W_B hub follows the same path after characterLeftSet", () => {
    const migrated = migrateLiveSetBeatsOnLoad(
      legacyWaitFollowDocument(),
      "2026-01-01T00:00:00.000Z",
    );
    expect(migrated.authoringMeta?.liveSetBeatsMigration?.status).toBe("complete");

    const session = new StoryPlaySession(migrated, undefined, {
      presentationAck: "immediate",
    });

    while (session.getViewModel().beatKind === "narration") {
      session.acknowledgeBeatPresented();
      session.finishNonLiveSetBeat();
    }

    expect(session.getViewModel().beatKind).toBe("liveSet");
    session.executeStageAction("bob", { kind: "leaveSet" });

    const vm = session.getViewModel();
    expect(vm.beatKind).toBe("narration");
    expect(vm.narrationText).toBe("You followed to the target.");
  });
});