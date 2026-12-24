import {
  createCompleteLiveSetBeatsMigrationStamp,
  emptyStoryLibraries,
  type StoryDocument,
} from "@storytime/schema";
import { describe, expect, it, vi } from "vitest";

import { BeatActiveWindow, LiveSetFollowPathSlot } from "./live-set-dispatch-queue.js";
import {
  collectSnapshotMatches,
  dispatchLiveSetSceneEvent,
} from "./live-set-listener-dispatcher.js";
import { resolveAttributePath } from "./attribute-path-resolver.js";
import { bootstrapLiveState } from "./live-state-bootstrap.js";
import { PlaytestError } from "./playtest-error.js";
import { StoryPlaySession } from "./story-play-session.js";

function listenerDoc(options?: {
  gatedFollow?: boolean;
  /** Start play on the Live Set hub (constructor runs on-beat follow immediately). */
  entryOnHub?: boolean;
  entryShowContinue?: boolean;
}): StoryDocument {
  const actId = "act";
  const sceneId = "scene";
  const entryId = "entry";
  const hubId = "hub";
  const targetId = "target";
  const edgeId = "edge_hub_target";
  return {
    formatVersion: 1,
    id: "story_ls_follow",
    title: "Follow",
    version: "1.0.0",
    entry: {
      actId,
      sceneId,
      beatId: options?.entryOnHub ? hubId : entryId,
    },
    acts: [{ id: actId, name: "Act", order: 1 }],
    scenes: [{ id: sceneId, name: "Scene", entryBeatId: entryId }],
    beats: [
      {
        id: entryId,
        sceneId,
        kind: "narration",
        title: "Entry",
        body: {
          text: "Start.",
          ...(options?.entryShowContinue ? { showContinue: true } : {}),
        },
      },
      {
        id: hubId,
        sceneId,
        kind: "liveSet",
        title: "Hub",
        body: {
          listeners: [
            {
              id: "lst_1",
              on: "beat.entered",
              when: { beatId: hubId },
              graph: {
                nodes: [
                  { id: "n_evt", type: "event" },
                  { id: "n_fp", type: "followPath", edgeId },
                ],
                edges: [{ id: "e1", source: "n_evt", target: "n_fp" }],
              },
            },
          ],
        },
      },
      {
        id: targetId,
        sceneId,
        kind: "narration",
        title: "Target",
        body: { text: "Landed here.", showContinue: true },
      },
    ],
    edges: {
      actScene: [],
      sceneBeat: [],
      beat: [
        { id: "edge_entry_hub", fromBeatId: entryId, toBeatId: hubId },
        {
          id: edgeId,
          fromBeatId: hubId,
          toBeatId: targetId,
          gates: options?.gatedFollow
            ? [{ op: "eq", source: "flag", key: "follow_open", value: true }]
            : undefined,
        },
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

describe("scene rules dispatch (group 2)", () => {
  it("applies scene rules on hearable events while play is on another beat", () => {
    const actId = "act";
    const sceneId = "scene";
    const entryId = "entry";
    const document: StoryDocument = {
      formatVersion: 1,
      id: "story_scene_rule_fx",
      title: "Scene rule",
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
              id: "rule_fx",
              on: "beat.entered",
              when: { beatId: entryId },
              graph: {
                nodes: [
                  { id: "n_evt", type: "event" },
                  {
                    id: "n_fx",
                    type: "applyEffects",
                    effects: [{ op: "setFlag", key: "scene_rule_fx", value: true }],
                  },
                ],
                edges: [{ id: "e1", source: "n_evt", target: "n_fx" }],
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
          title: "Entry",
          body: { text: "Start.", showContinue: true },
        },
      ],
      edges: { actScene: [], sceneBeat: [], beat: [] },
      libraries: emptyStoryLibraries(),
    };

    const liveState = bootstrapLiveState(document);
    dispatchLiveSetSceneEvent(
      {
        document,
        armedLiveSetBeatIds: new Set(),
        currentBeatId: entryId,
        followPathSlot: new LiveSetFollowPathSlot(),
        beatActiveWindow: new BeatActiveWindow(),
        liveState,
      },
      "beat.entered",
      { beatId: entryId },
    );
    expect(liveState.flags.get("scene_rule_fx")).toBe(true);
  });

  it("applies scene rules in list order and ignores Live Set apply nodes", () => {
    const actId = "act";
    const sceneId = "scene";
    const entryId = "entry";
    const hubId = "hub";
    const attrKey = "scenes.scene.order_n";
    const document: StoryDocument = {
      formatVersion: 1,
      id: "story_scene_rules_ignore_ls_apply",
      title: "Order",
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
              id: "rule_inc",
              on: "beat.entered",
              when: { beatId: entryId },
              graph: {
                nodes: [
                  {
                    id: "n_apply",
                    type: "applyEffects",
                    effects: [{ op: "increment", key: attrKey, delta: 1 }],
                  },
                ],
                edges: [],
              },
            },
            {
              id: "rule_set",
              on: "beat.entered",
              when: { beatId: entryId },
              graph: {
                nodes: [
                  {
                    id: "n_set",
                    type: "applyEffects",
                    effects: [{ op: "setAttribute", key: attrKey, value: 10 }],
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
          title: "Entry",
          body: { text: "Start.", showContinue: true },
        },
        {
          id: hubId,
          sceneId,
          kind: "liveSet",
          title: "Hub",
          body: {
            listeners: [
              {
                id: "lst_legacy_apply",
                on: "beat.entered",
                when: { beatId: entryId },
                graph: {
                  nodes: [
                    {
                      id: "n_apply",
                      type: "applyEffects",
                      effects: [{ op: "setAttribute", key: attrKey, value: 99 }],
                    },
                  ],
                  edges: [],
                },
              },
            ],
          },
        },
      ],
      edges: { actScene: [], sceneBeat: [], beat: [] },
      libraries: emptyStoryLibraries(),
      entityAttributeDefinitions: {
        story: [],
        act: [],
        scene: [{ machineName: "order_n", label: "N", valueType: "integer" }],
        beat: [],
        character: [],
        location: [],
      },
      authoringMeta: {
        liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
          "2026-01-01T00:00:00.000Z",
        ),
      },
    };

    const liveState = bootstrapLiveState(document);
    dispatchLiveSetSceneEvent(
      {
        document,
        armedLiveSetBeatIds: new Set([hubId]),
        currentBeatId: entryId,
        followPathSlot: new LiveSetFollowPathSlot(),
        beatActiveWindow: new BeatActiveWindow(),
        liveState,
      },
      "beat.entered",
      { beatId: entryId },
    );
    expect(resolveAttributePath(liveState.attributes, attrKey)).toBe(10);
  });

  it("uses one pre-effect snapshot so scene-rule state changes do not add listeners mid-dispatch", () => {
    const actId = "act";
    const sceneId = "scene";
    const entryId = "entry";
    const hubId = "hub";
    const flagKey = "gate_flip";
    const document: StoryDocument = {
      formatVersion: 1,
      id: "story_snapshot_cross_group",
      title: "Cross group",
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
              id: "rule_set_flag",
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
            {
              id: "rule_gated",
              on: "beat.entered",
              when: { beatId: entryId },
              stateCondition: { op: "eq", source: "flag", key: flagKey, value: true },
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
          title: "Entry",
          body: { text: "Start.", showContinue: true },
          beatListeners: [
            {
              id: "bl_not_flag",
              on: "beat.entered",
              when: { beatId: entryId },
              stateCondition: {
                op: "not",
                gate: { op: "eq", source: "flag", key: flagKey, value: true },
              },
              graph: {
                nodes: [
                  {
                    id: "n_bl",
                    type: "applyEffects",
                    effects: [{ op: "setFlag", key: "beat_local_fired", value: true }],
                  },
                ],
                edges: [],
              },
            },
          ],
        },
        {
          id: hubId,
          sceneId,
          kind: "liveSet",
          name: "Hub",
          body: { listeners: [] },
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
    dispatchLiveSetSceneEvent(
      {
        document,
        armedLiveSetBeatIds: new Set([hubId]),
        currentBeatId: entryId,
        followPathSlot: new LiveSetFollowPathSlot(),
        beatActiveWindow: new BeatActiveWindow(),
        liveState,
      },
      "beat.entered",
      { beatId: entryId },
    );

    expect(liveState.flags.get(flagKey)).toBe(true);
    expect(liveState.flags.get("beat_local_fired")).toBe(true);
    expect(liveState.flags.get("gated_fired")).toBeUndefined();
  });

  it("collectSnapshotMatches preserves sceneRules array order", () => {
    const actId = "act";
    const sceneId = "scene";
    const entryId = "entry";
    const document: StoryDocument = {
      formatVersion: 1,
      id: "story_snapshot",
      title: "Snapshot",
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
              id: "rule_first",
              on: "beat.entered",
              when: { beatId: entryId },
              graph: {
                nodes: [
                  {
                    id: "n1",
                    type: "applyEffects",
                    effects: [{ op: "setFlag", key: "a", value: true }],
                  },
                ],
                edges: [],
              },
            },
            {
              id: "rule_second",
              on: "beat.entered",
              when: { beatId: entryId },
              graph: {
                nodes: [
                  {
                    id: "n2",
                    type: "applyEffects",
                    effects: [{ op: "setFlag", key: "b", value: true }],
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
          title: "Entry",
          body: { text: "Start.", showContinue: true },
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
      "beat.entered",
      { beatId: entryId },
      liveState,
      entryId,
    );
    expect(snapshot.sceneRules.map((listener) => listener.id)).toEqual([
      "rule_first",
      "rule_second",
    ]);
  });
});

describe("dispatchLiveSetSceneEvent on-beat follow", () => {
  it("queues follow path when beat.entered matches on the Live Set", () => {
    const document = listenerDoc();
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
    expect(slot.peek()).toBe("edge_hub_target");
  });

  it("applies scene-rule effects via StoryPlaySession while play is off the Live Set hub", () => {
    const actId = "act";
    const sceneId = "scene";
    const entryId = "entry";
    const hubId = "hub";
    const document: StoryDocument = {
      formatVersion: 1,
      id: "story_ls_off_fx",
      title: "Off fx",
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
              id: "rule_fx",
              on: "beat.entered",
              when: { beatId: entryId },
              graph: {
                nodes: [
                  { id: "n_evt", type: "event" },
                  {
                    id: "n_fx",
                    type: "applyEffects",
                    effects: [{ op: "setFlag", key: "scene_listener_fx", value: true }],
                  },
                ],
                edges: [{ id: "e1", source: "n_evt", target: "n_fx" }],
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
          title: "Entry",
          body: { text: "Start.", showContinue: true },
        },
        {
          id: hubId,
          sceneId,
          kind: "liveSet",
          title: "Hub",
          body: { listeners: [] },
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

    const session = new StoryPlaySession(document, undefined, {
      presentationAck: "immediate",
    });
    expect(session.getLiveState().flags.get("scene_listener_fx")).toBe(true);
  });

  it("does not follow when play is off the Live Set beat", () => {
    const document = listenerDoc();
    const slot = new LiveSetFollowPathSlot();
    dispatchLiveSetSceneEvent(
      {
        document,
        armedLiveSetBeatIds: new Set(["hub"]),
        currentBeatId: "entry",
        followPathSlot: slot,
        beatActiveWindow: new BeatActiveWindow(),
        liveState: bootstrapLiveState(document),
      },
      "beat.entered",
      { beatId: "hub" },
    );
    expect(slot.peek()).toBeNull();
  });
});

describe("StoryPlaySession Live Set follow listener", () => {
  it("follows to the target beat when entering a Live Set with beat.entered listener", () => {
    const session = new StoryPlaySession(listenerDoc(), undefined, {
      presentationAck: "immediate",
    });
    session.acknowledgeBeatPresented();
    const view = session.getViewModel();
    expect(view.beatKind).toBe("narration");
    expect(view.narrationText).toBe("Landed here.");
  });

  it("dispatches beat.ended for the Live Set when leaving via follow path", () => {
    const document = listenerDoc();
    const session = new StoryPlaySession(document, undefined, {
      presentationAck: "ui",
    });
    const dispatched: Array<{ event: string; beatId?: string }> = [];
    const original = (
      session as unknown as {
        dispatchEvent: (event: string, context?: { beatId?: string }) => void;
      }
    ).dispatchEvent.bind(session);
    vi.spyOn(
      session as unknown as {
        dispatchEvent: (event: string, context?: { beatId?: string }) => void;
      },
      "dispatchEvent",
    ).mockImplementation((event, context) => {
      dispatched.push({ event, beatId: context?.beatId });
      return original(event, context);
    });
    session.acknowledgeBeatPresented();
    expect(
      dispatched.some((item) => item.event === "beat.ended" && item.beatId === "hub"),
    ).toBe(true);
  });

  it("raises edge_gates_failed when a listener follow path edge is gated unavailable", () => {
    let error: unknown;
    try {
      new StoryPlaySession(listenerDoc({ gatedFollow: true, entryOnHub: true }), undefined, {
        presentationAck: "immediate",
      });
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(PlaytestError);
    expect((error as PlaytestError).code).toBe("edge_gates_failed");
  });

  it("clears stale dispatch events on restart after listener follow fails", () => {
    const document = listenerDoc({ gatedFollow: true, entryShowContinue: true });
    const session = new StoryPlaySession(document, undefined, {
      presentationAck: "immediate",
    });
    expect(session.getViewModel().phase).toBe("running");
    expect(session.getViewModel().narrationText).toBe("Start.");

    session.continue();
    expect(session.getViewModel().phase).toBe("error");
    expect(session.getDispatchQueueDepth()).toBe(0);

    session.restart();
    const view = session.getViewModel();
    expect(view.phase).toBe("running");
    expect(view.beatKind).toBe("narration");
    expect(view.narrationText).toBe("Start.");
    expect(session.getDispatchQueueDepth()).toBe(0);
  });
});