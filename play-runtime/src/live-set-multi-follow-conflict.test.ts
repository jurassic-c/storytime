import {
  createCompleteLiveSetBeatsMigrationStamp,
  emptyStoryLibraries,
  type StoryDocument,
} from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { dispatchLiveSetSceneEvent } from "./live-set-listener-dispatcher.js";
import { bootstrapLiveState } from "./live-state-bootstrap.js";
import { BeatActiveWindow, LiveSetFollowPathSlot } from "./live-set-dispatch-queue.js";
import { PlaytestError } from "./playtest-error.js";
import { StoryPlaySession } from "./story-play-session.js";

function listenerGraph(edgeId: string) {
  return {
    nodes: [
      { id: "n_evt", type: "event" as const },
      { id: "n_fp", type: "followPath" as const, edgeId },
    ],
    edges: [{ id: "e1", source: "n_evt", target: "n_fp" }],
  };
}

function multiFollowConflictDocument(): StoryDocument {
  const actId = "act";
  const sceneId = "scene";
  const entryId = "entry";
  const hubA = "hub_a";
  const hubB = "hub_b";
  const targetA = "target_a";
  const targetB = "target_b";
  const edgeHubA = "edge_hub_a";
  const edgeHubB = "edge_hub_b";

  return {
    formatVersion: 1,
    id: "story_multi_follow",
    title: "Multi follow",
    version: "1.0.0",
    entry: { actId, sceneId, beatId: entryId },
    acts: [{ id: actId, name: "Act", order: 1 }],
    scenes: [{ id: sceneId, name: "Scene", entryBeatId: entryId }],
    beats: [
      {
        id: entryId,
        sceneId,
        kind: "narration",
        title: "Entry narration",
        body: { text: "Open." },
      },
      {
        id: hubA,
        sceneId,
        kind: "liveSet",
        title: "Bar floor",
        body: {
          listeners: [
            {
              id: "lst_a",
              on: "beat.entered",
              when: { beatId: entryId },
              graph: listenerGraph(edgeHubA),
            },
          ],
        },
      },
      {
        id: hubB,
        sceneId,
        kind: "liveSet",
        title: "Back room",
        body: {
          listeners: [
            {
              id: "lst_b",
              on: "beat.entered",
              when: { beatId: entryId },
              graph: listenerGraph(edgeHubB),
            },
          ],
        },
      },
      {
        id: targetA,
        sceneId,
        kind: "narration",
        title: "Target A",
        body: { text: "A.", showContinue: true },
      },
      {
        id: targetB,
        sceneId,
        kind: "narration",
        title: "Target B",
        body: { text: "B.", showContinue: true },
      },
    ],
    edges: {
      actScene: [],
      sceneBeat: [],
      beat: [
        { id: edgeHubA, fromBeatId: hubA, toBeatId: targetA },
        { id: edgeHubB, fromBeatId: hubB, toBeatId: targetB },
      ],
    },
    libraries: emptyStoryLibraries(),
    authoringMeta: {
      liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
        "2026-01-01T00:00:00.000Z",
      ),
    },
  };
}

describe("live set multi-follow conflict", () => {
  it("raises when two armed Live Sets would follow on the same dispatch", () => {
    const document = multiFollowConflictDocument();
    const slot = new LiveSetFollowPathSlot();
    let error: unknown;
    try {
      dispatchLiveSetSceneEvent(
        {
          document,
          armedLiveSetBeatIds: new Set(["hub_a", "hub_b"]),
          currentBeatId: "entry",
          followPathSlot: slot,
          beatActiveWindow: new BeatActiveWindow(),
          liveState: bootstrapLiveState(document),
        },
        "beat.entered",
        { beatId: "entry" },
      );
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(PlaytestError);
    const playtestError = error as PlaytestError;
    expect(playtestError.code).toBe("live_set_multi_follow_conflict");
    expect(playtestError.message).toMatch(/Bar floor/);
    expect(playtestError.message).toMatch(/Back room/);
    expect(playtestError.message).toMatch(/Beat enters/);
    expect(playtestError.message).toMatch(/would both follow a path/i);
    expect(slot.peek()).toBeNull();
  });

  it("does not raise when only one Live Set would follow", () => {
    const document = multiFollowConflictDocument();
    document.beats = document.beats.map((beat) =>
      beat.id === "hub_b"
        ? {
            ...beat,
            body: { listeners: [] },
          }
        : beat,
    );
    const slot = new LiveSetFollowPathSlot();
    expect(() =>
      dispatchLiveSetSceneEvent(
        {
          document,
          armedLiveSetBeatIds: new Set(["hub_a", "hub_b"]),
          currentBeatId: "entry",
          followPathSlot: slot,
          beatActiveWindow: new BeatActiveWindow(),
          liveState: bootstrapLiveState(document),
        },
        "beat.entered",
        { beatId: "entry" },
      ),
    ).not.toThrow();
    expect(slot.peek()).toBeNull();
  });

  it("hard-stops StoryPlaySession when entry beat.entered conflicts", () => {
    let error: unknown;
    try {
      new StoryPlaySession(multiFollowConflictDocument(), undefined, {
        presentationAck: "immediate",
      });
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(PlaytestError);
    expect((error as PlaytestError).code).toBe("live_set_multi_follow_conflict");
  });
});