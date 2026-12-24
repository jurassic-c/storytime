import {
  createCompleteLiveSetBeatsMigrationStamp,
  emptyStoryLibraries,
  type StoryDocument,
} from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { BeatActiveWindow, LiveSetFollowPathSlot } from "./live-set-dispatch-queue.js";
import {
  collectSnapshotMatches,
  dispatchLiveSetSceneEvent,
} from "./live-set-listener-dispatcher.js";
import { resolveAttributePath } from "./attribute-path-resolver.js";
import { bootstrapLiveState } from "./live-state-bootstrap.js";

function dispatchCtx(
  document: StoryDocument,
  liveState: ReturnType<typeof bootstrapLiveState>,
  options: {
    currentBeatId: string;
    armed?: Set<string>;
    window?: BeatActiveWindow;
  },
) {
  return {
    document,
    armedLiveSetBeatIds: options.armed ?? new Set<string>(),
    currentBeatId: options.currentBeatId,
    followPathSlot: new LiveSetFollowPathSlot(),
    beatActiveWindow: options.window ?? new BeatActiveWindow(),
    liveState,
  };
}

describe("beat listeners dispatch (group 1)", () => {
  it("runs beat listeners before scene rules on the same event", () => {
    const actId = "act";
    const sceneId = "scene";
    const moveId = "move";
    const attrKey = "scenes.scene.fear";
    const document: StoryDocument = {
      formatVersion: 1,
      id: "story_beat_before_scene",
      title: "Order",
      version: "1.0.0",
      entry: { actId, sceneId, beatId: moveId },
      acts: [{ id: actId, name: "Act", order: 1 }],
      scenes: [
        {
          id: sceneId,
          name: "Scene",
          entryBeatId: moveId,
          sceneRules: [
            {
              id: "rule_inc",
              on: "beat.entered",
              when: { beatId: moveId },
              graph: {
                nodes: [
                  {
                    id: "n_inc_scene",
                    type: "applyEffects",
                    effects: [{ op: "increment", key: attrKey, delta: 1 }],
                  },
                ],
                edges: [],
              },
            },
          ],
        },
      ],
      beats: [
        {
          id: moveId,
          sceneId,
          kind: "moveCharacter",
          title: "Move",
          body: { steps: [] },
          beatListeners: [
            {
              id: "bl_set",
              on: "beat.entered",
              when: { beatId: moveId },
              graph: {
                nodes: [
                  {
                    id: "n_set",
                    type: "applyEffects",
                    effects: [{ op: "setAttribute", key: attrKey, value: 5 }],
                  },
                ],
                edges: [],
              },
            },
          ],
        },
      ],
      edges: { actScene: [], sceneBeat: [], beat: [] },
      libraries: emptyStoryLibraries(),
      authoringMeta: {
        liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
          "2026-01-01T00:00:00.000Z",
        ),
      },
    };

    const liveState = bootstrapLiveState(document);
    const window = new BeatActiveWindow();
    dispatchLiveSetSceneEvent(
      dispatchCtx(document, liveState, { currentBeatId: moveId, window }),
      "beat.entered",
      { beatId: moveId },
    );
    expect(resolveAttributePath(liveState.attributes, attrKey)).toBe(6);
  });

  it("does not hear scene.start (TQ-07)", () => {
    const actId = "act";
    const sceneId = "scene";
    const entryId = "entry";
    const document: StoryDocument = {
      formatVersion: 1,
      id: "story_scene_start",
      title: "Scene start",
      version: "1.0.0",
      entry: { actId, sceneId, beatId: entryId },
      acts: [{ id: actId, name: "Act", order: 1 }],
      scenes: [{ id: sceneId, name: "Scene", entryBeatId: entryId }],
      beats: [
        {
          id: entryId,
          sceneId,
          kind: "narration",
          body: { text: "Hi.", showContinue: true },
          beatListeners: [
            {
              id: "bl_scene",
              on: "scene.start",
              graph: {
                nodes: [
                  {
                    id: "n_fx",
                    type: "applyEffects",
                    effects: [{ op: "setFlag", key: "heard", value: true }],
                  },
                ],
                edges: [],
              },
            },
          ],
        },
      ],
      edges: { actScene: [], sceneBeat: [], beat: [] },
      libraries: emptyStoryLibraries(),
      authoringMeta: {
        liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
          "2026-01-01T00:00:00.000Z",
        ),
      },
    };

    const liveState = bootstrapLiveState(document);
    const window = new BeatActiveWindow();
    window.beforeDispatch("beat.entered", { beatId: entryId });
    dispatchLiveSetSceneEvent(
      dispatchCtx(document, liveState, { currentBeatId: entryId, window }),
      "scene.start",
    );
    expect(liveState.flags.get("heard")).toBeUndefined();
  });

  it("freezes beat-local vs scene-rule snapshot on the same event (D1 group 1)", () => {
    const actId = "act";
    const sceneId = "scene";
    const entryId = "entry";
    const flagKey = "gate_flip";
    const document: StoryDocument = {
      formatVersion: 1,
      id: "story_bl_snapshot",
      title: "Beat local snapshot",
      version: "1.0.0",
      entry: { actId, sceneId, beatId: entryId },
      acts: [{ id: actId, name: "Act", order: 1 }],
      scenes: [
        {
          id: sceneId,
          name: "Scene",
          entryBeatId: entryId,
          sceneRules: [
            {
              id: "rule_gated",
              on: "beat.entered",
              when: { beatId: entryId },
              stateCondition: { op: "eq", source: "flag", key: flagKey, value: false },
              graph: {
                nodes: [
                  {
                    id: "n_gated",
                    type: "applyEffects",
                    effects: [{ op: "setFlag", key: "gated_fired", value: true }],
                  },
                ],
                edges: [],
              },
            },
          ],
        },
      ],
      beats: [
        {
          id: entryId,
          sceneId,
          kind: "narration",
          body: { text: "Hi.", showContinue: true },
          beatListeners: [
            {
              id: "bl_set_flag",
              on: "beat.entered",
              when: { beatId: entryId },
              graph: {
                nodes: [
                  {
                    id: "n_set",
                    type: "applyEffects",
                    effects: [{ op: "setFlag", key: flagKey, value: true }],
                  },
                ],
                edges: [],
              },
            },
          ],
        },
      ],
      edges: { actScene: [], sceneBeat: [], beat: [] },
      libraries: {
        ...emptyStoryLibraries(),
        flags: [{ key: "gate_flip", initial: false }],
      },
      authoringMeta: {
        liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
          "2026-01-01T00:00:00.000Z",
        ),
      },
    };

    const liveState = bootstrapLiveState(document);
    const window = new BeatActiveWindow();
    dispatchLiveSetSceneEvent(
      dispatchCtx(document, liveState, { currentBeatId: entryId, window }),
      "beat.entered",
      { beatId: entryId },
    );
    expect(liveState.flags.get("gated_fired")).toBe(true);
    expect(liveState.flags.get("gate_flip")).toBe(true);
  });

  it("reorder beat listener rows — dispatch order matches persisted order", () => {
    const actId = "act";
    const sceneId = "scene";
    const moveId = "move";
    const document: StoryDocument = {
      formatVersion: 1,
      id: "story_bl_order",
      title: "Order",
      version: "1.0.0",
      entry: { actId, sceneId, beatId: moveId },
      acts: [{ id: actId, name: "Act", order: 1 }],
      scenes: [{ id: sceneId, name: "Scene", entryBeatId: moveId }],
      beats: [
        {
          id: moveId,
          sceneId,
          kind: "narration",
          body: { text: "x", showContinue: true },
          beatListeners: [
            {
              id: "bl_first",
              on: "beat.entered",
              when: { beatId: moveId },
              graph: {
                nodes: [
                  {
                    id: "n1",
                    type: "applyEffects",
                    effects: [{ op: "setFlag", key: "order", value: "first" }],
                  },
                ],
                edges: [],
              },
            },
            {
              id: "bl_second",
              on: "beat.entered",
              when: { beatId: moveId },
              graph: {
                nodes: [
                  {
                    id: "n2",
                    type: "applyEffects",
                    effects: [{ op: "setFlag", key: "order", value: "second" }],
                  },
                ],
                edges: [],
              },
            },
          ],
        },
      ],
      edges: { actScene: [], sceneBeat: [], beat: [] },
      libraries: emptyStoryLibraries(),
      authoringMeta: {
        liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
          "2026-01-01T00:00:00.000Z",
        ),
      },
    };

    const liveState = bootstrapLiveState(document);
    const window = new BeatActiveWindow();
    dispatchLiveSetSceneEvent(
      dispatchCtx(document, liveState, { currentBeatId: moveId, window }),
      "beat.entered",
      { beatId: moveId },
    );
    expect(liveState.flags.get("order")).toBe("second");
  });

  it("beat.ended scopes beat-local matching to the ended beat id", () => {
    const actId = "act";
    const sceneId = "scene";
    const hubId = "hub";
    const document: StoryDocument = {
      formatVersion: 1,
      id: "story_ended_scope",
      title: "Ended scope",
      version: "1.0.0",
      entry: { actId, sceneId, beatId: hubId },
      acts: [{ id: actId, name: "Act", order: 1 }],
      scenes: [{ id: sceneId, name: "Scene", entryBeatId: hubId }],
      beats: [
        {
          id: hubId,
          sceneId,
          kind: "narration",
          body: { text: "Hub" },
          beatListeners: [
            {
              id: "bl_ended",
              on: "beat.ended",
              when: { beatId: hubId },
              graph: {
                nodes: [{ id: "n_evt", type: "event" }],
                edges: [],
              },
            },
          ],
        },
      ],
      edges: { actScene: [], sceneBeat: [], beat: [] },
      libraries: emptyStoryLibraries(),
    };

    const liveState = bootstrapLiveState(document);
    const snapshot = collectSnapshotMatches(
      document,
      new Set(),
      sceneId,
      "beat.ended",
      { beatId: hubId },
      liveState,
      "target",
    );
    expect(snapshot.beatLocal.map((listener) => listener.id)).toEqual(["bl_ended"]);
  });
});