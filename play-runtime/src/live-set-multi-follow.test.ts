import {
  createCompleteLiveSetBeatsMigrationStamp,
  emptyStoryLibraries,
  type StoryDocument,
} from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { BeatActiveWindow, LiveSetFollowPathSlot } from "./live-set-dispatch-queue.js";
import { dispatchLiveSetSceneEvent } from "./live-set-listener-dispatcher.js";
import { bootstrapLiveState } from "./live-state-bootstrap.js";
import { StoryPlaySession } from "./story-play-session.js";

function buildFollowListener(id: string, followEdgeId: string) {
  return {
    id,
    on: "beat.entered",
    when: { beatId: "hub" },
    graph: {
      nodes: [
        { id: `${id}_event`, type: "event" },
        { id: `${id}_follow`, type: "followPath", edgeId: followEdgeId },
      ],
      edges: [{ id: `${id}_edge_chain_follow`, source: `${id}_event`, target: `${id}_follow` }],
    },
  };
}

function buildApplyBeatListener(id: string, flagValue: boolean) {
  return {
    id: `${id}_apply`,
    on: "beat.entered",
    when: { beatId: "hub" },
    graph: {
      nodes: [
        { id: `${id}_event`, type: "event" },
        {
          id: `${id}_fx`,
          type: "applyEffects",
          effects: [{ op: "setFlag", key: "multi_listener_flag", value: flagValue }],
        },
      ],
      edges: [{ id: `${id}_edge_evt_fx`, source: `${id}_event`, target: `${id}_fx` }],
    },
  };
}

function multiListenerDocument(listenerIdsInOrder: string[]): StoryDocument {
  const actId = "act";
  const sceneId = "scene";
  const hubId = "hub";
  const targetA = "target_a";
  const targetB = "target_b";
  const edgeA = "edge_a";
  const edgeB = "edge_b";

  const configs: Record<
    string,
    { followEdgeId: string; flagValue: boolean; title: string; text: string }
  > = {
    lst_first: {
      followEdgeId: edgeA,
      flagValue: false,
      title: "Target A",
      text: "Landed on path A.",
    },
    lst_second: {
      followEdgeId: edgeB,
      flagValue: true,
      title: "Target B",
      text: "Landed on path B.",
    },
  };

  const followListeners = listenerIdsInOrder.map((id) =>
    buildFollowListener(id, configs[id]!.followEdgeId),
  );
  const beatListeners = listenerIdsInOrder.map((id) =>
    buildApplyBeatListener(id, configs[id]!.flagValue),
  );

  return {
    formatVersion: 1,
    id: "story_multi_listener",
    title: "Multi listener",
    version: "1.0.0",
    entry: { actId, sceneId, beatId: hubId },
    acts: [{ id: actId, name: "Act", order: 1 }],
    scenes: [{ id: sceneId, name: "Scene", entryBeatId: hubId }],
    beats: [
      {
        id: hubId,
        sceneId,
        kind: "liveSet",
        title: "Hub",
        beatListeners,
        body: { listeners: followListeners },
      },
      {
        id: targetA,
        sceneId,
        kind: "narration",
        title: configs.lst_first.title,
        body: { text: configs.lst_first.text, showContinue: true },
      },
      {
        id: targetB,
        sceneId,
        kind: "narration",
        title: configs.lst_second.title,
        body: { text: configs.lst_second.text, showContinue: true },
      },
    ],
    edges: {
      actScene: [],
      sceneBeat: [],
      beat: [
        { id: edgeA, fromBeatId: hubId, toBeatId: targetA },
        { id: edgeB, fromBeatId: hubId, toBeatId: targetB },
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

describe("multi-listener follow and apply effects", () => {
  it("applies beat listener effects then last follow path wins on-beat", () => {
    const document = multiListenerDocument(["lst_first", "lst_second"]);
    const slot = new LiveSetFollowPathSlot();
    const liveState = bootstrapLiveState(document);
    dispatchLiveSetSceneEvent(
      {
        document,
        armedLiveSetBeatIds: new Set(["hub"]),
        currentBeatId: "hub",
        followPathSlot: slot,
        beatActiveWindow: new BeatActiveWindow(),
        liveState,
      },
      "beat.entered",
      { beatId: "hub" },
    );
    expect(liveState.flags.get("multi_listener_flag")).toBe(true);
    expect(slot.peek()).toBe("edge_b");
  });

  it("reordering listeners changes which follow path wins", () => {
    const document = multiListenerDocument(["lst_second", "lst_first"]);
    const slot = new LiveSetFollowPathSlot();
    dispatchLiveSetSceneEvent(
      {
        document,
        armedLiveSetBeatIds: new Set(["hub"]),
        currentBeatId: "hub",
        followPathSlot: slot,
        beatActiveWindow: new BeatActiveWindow(),
        liveState: bootstrapLiveState(document),
      },
      "beat.entered",
      { beatId: "hub" },
    );
    expect(slot.peek()).toBe("edge_a");
  });

  it("StoryPlaySession lands on the narration for the last follow in persisted order", () => {
    const session = new StoryPlaySession(
      multiListenerDocument(["lst_first", "lst_second"]),
      undefined,
      { presentationAck: "immediate" },
    );
    session.acknowledgeBeatPresented();
    expect(session.getViewModel().narrationText).toBe("Landed on path B.");
  });
});