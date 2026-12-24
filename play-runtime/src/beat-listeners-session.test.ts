import {
  createCompleteLiveSetBeatsMigrationStamp,
  emptyStoryLibraries,
  type StoryDocument,
} from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { FakeClock } from "./clock.js";
import { BeatActiveWindow, LiveSetFollowPathSlot } from "./live-set-dispatch-queue.js";
import {
  dispatchLiveSetSceneEvent,
} from "./live-set-listener-dispatcher.js";
import { bootstrapLiveState } from "./live-state-bootstrap.js";
import { resolveAttributePath } from "./attribute-path-resolver.js";
import { StoryPlaySession } from "./story-play-session.js";

const stamp = createCompleteLiveSetBeatsMigrationStamp("2026-01-01T00:00:00.000Z");

function barSceneSet(sceneId: string) {
  const setId = "bar_floor";
  return {
    scene: {
      attachedSetIds: [setId],
      activeSetId: setId,
      attachedCharacterIds: ["alice"],
      characterSetPlayStart: {
        alice: { [setId]: { present: true } },
      },
    },
    setId,
    libraries: {
      characters: [{ id: "alice", name: "Alice" }],
      sets: [
        {
          id: setId,
          name: "Bar",
          locations: [{ id: "booth_a", name: "Booth A" }],
        },
      ],
      attributes: [],
      objects: [],
      plotElements: [],
      locations: [],
      flags: [],
      assets: [],
    },
  };
}

describe("StoryPlaySession beat listeners (phase 03b)", () => {
  it("Move entered via Live Set follow hears beat-local characterEnteredSetLocation", () => {
    const storyId = "story_bl_follow_move";
    const actId = "act";
    const sceneId = "scene";
    const hubId = "hub";
    const moveId = "move";
    const afterId = "after";
    const attrKey = `scenes.${sceneId}.fear`;
    const { scene, setId, libraries } = barSceneSet(sceneId);

    const document: StoryDocument = {
      formatVersion: 1,
      id: storyId,
      title: "Follow move",
      version: "1.0.0",
      entry: { actId, sceneId, beatId: hubId },
      acts: [{ id: actId, name: "Act", order: 1 }],
      scenes: [{ id: sceneId, name: "Scene", entryBeatId: hubId, ...scene }],
      beats: [
        {
          id: hubId,
          sceneId,
          kind: "liveSet",
          title: "Hub",
          body: {
            listeners: [
              {
                id: "lst_follow_move",
                on: "beat.entered",
                when: { beatId: hubId },
                graph: {
                  nodes: [
                    { id: "n_evt", type: "event" },
                    { id: "n_fp", type: "followPath", edgeId: "edge_hub_move" },
                  ],
                  edges: [{ id: "e1", source: "n_evt", target: "n_fp" }],
                },
              },
            ],
          },
        },
        {
          id: moveId,
          sceneId,
          kind: "moveCharacter",
          title: "To booth",
          body: {
            steps: [
              {
                op: "moveCharacterToLocation",
                characterId: "alice",
                setId,
                locationId: "booth_a",
              },
            ],
          },
          beatListeners: [
            {
              id: "bl_location",
              on: "characterEnteredSetLocation",
              when: { characterId: "alice", setId, locationId: "booth_a" },
              graph: {
                nodes: [
                  {
                    id: "n_fx",
                    type: "applyEffects",
                    effects: [{ op: "increment", key: attrKey, delta: 1 }],
                  },
                ],
                edges: [],
              },
            },
          ],
        },
        {
          id: afterId,
          sceneId,
          kind: "narration",
          title: "After",
          body: { text: "Done.", showContinue: true },
        },
      ],
      edges: {
        actScene: [],
        sceneBeat: [],
        beat: [
          { id: "edge_hub_move", fromBeatId: hubId, toBeatId: moveId },
          { id: "edge_move_after", fromBeatId: moveId, toBeatId: afterId },
        ],
      },
      libraries,
      entityAttributeDefinitions: {
        story: [],
        act: [],
        scene: [{ machineName: "fear", label: "Fear", valueType: "integer" }],
        beat: [],
        character: [],
        location: [],
      },
      authoringMeta: { liveSetBeatsMigration: stamp },
    };

    const session = new StoryPlaySession(document);
    expect(resolveAttributePath(session.getLiveState().attributes, attrKey)).toBe(1);
    expect(session.getViewModel().position.beatId).toBe(afterId);
  });

  it("Timer beat beat-local listener hears timer.completed while the beat window is open", () => {
    const clock = new FakeClock(0);
    const storyId = "story_bl_timer";
    const actId = "act";
    const sceneId = "scene";
    const timerId = "timer";
    const afterId = "after";
    const attrKey = `scenes.${sceneId}.ticks`;

    const document: StoryDocument = {
      formatVersion: 1,
      id: storyId,
      title: "Timer listener",
      version: "1.0.0",
      entry: { actId, sceneId, beatId: timerId },
      acts: [{ id: actId, name: "Act", order: 1 }],
      scenes: [{ id: sceneId, name: "Scene", entryBeatId: timerId }],
      beats: [
        {
          id: timerId,
          sceneId,
          kind: "timer",
          title: "Wait",
          body: { durationMs: 500 },
          beatListeners: [
            {
              id: "bl_timer_done",
              on: "timer.completed",
              graph: {
                nodes: [
                  {
                    id: "n_fx",
                    type: "applyEffects",
                    effects: [{ op: "increment", key: attrKey, delta: 1 }],
                  },
                ],
                edges: [],
              },
            },
          ],
        },
        {
          id: afterId,
          sceneId,
          kind: "narration",
          title: "After timer",
          body: { text: "Timer finished.", showContinue: true },
        },
      ],
      edges: {
        actScene: [],
        sceneBeat: [],
        beat: [{ id: "edge_t_a", fromBeatId: timerId, toBeatId: afterId }],
      },
      libraries: emptyStoryLibraries(),
      entityAttributeDefinitions: {
        story: [],
        act: [],
        scene: [{ machineName: "ticks", label: "Ticks", valueType: "integer" }],
        beat: [],
        character: [],
        location: [],
      },
      authoringMeta: { liveSetBeatsMigration: stamp },
    };

    const session = new StoryPlaySession(document, clock);
    expect(session.getViewModel().position.beatId).toBe(timerId);
    clock.advance(500);
    session.tick();
    expect(resolveAttributePath(session.getLiveState().attributes, attrKey)).toBe(1);
    expect(session.getViewModel().position.beatId).toBe(afterId);
  });

  it("Timer entered via follow path hears timer.completed on beat listeners", () => {
    const clock = new FakeClock(0);
    const storyId = "story_bl_follow_timer";
    const actId = "act";
    const sceneId = "scene";
    const hubId = "hub";
    const timerId = "timer";
    const afterId = "after";
    const attrKey = `scenes.${sceneId}.ticks`;

    const document: StoryDocument = {
      formatVersion: 1,
      id: storyId,
      title: "Follow timer",
      version: "1.0.0",
      entry: { actId, sceneId, beatId: hubId },
      acts: [{ id: actId, name: "Act", order: 1 }],
      scenes: [
        {
          id: sceneId,
          name: "Scene",
          entryBeatId: hubId,
          attachedSetIds: [],
          activeSetId: "",
          attachedCharacterIds: [],
        },
      ],
      beats: [
        {
          id: hubId,
          sceneId,
          kind: "liveSet",
          title: "Hub",
          body: {
            listeners: [
              {
                id: "lst_to_timer",
                on: "beat.entered",
                when: { beatId: hubId },
                graph: {
                  nodes: [
                    { id: "n_evt", type: "event" },
                    { id: "n_fp", type: "followPath", edgeId: "edge_hub_timer" },
                  ],
                  edges: [{ id: "e1", source: "n_evt", target: "n_fp" }],
                },
              },
            ],
          },
        },
        {
          id: timerId,
          sceneId,
          kind: "timer",
          title: "Countdown",
          body: { durationMs: 250 },
          beatListeners: [
            {
              id: "bl_timer_done",
              on: "timer.completed",
              graph: {
                nodes: [
                  {
                    id: "n_fx",
                    type: "applyEffects",
                    effects: [{ op: "increment", key: attrKey, delta: 1 }],
                  },
                ],
                edges: [],
              },
            },
          ],
        },
        {
          id: afterId,
          sceneId,
          kind: "narration",
          title: "After",
          body: { text: "Done.", showContinue: true },
        },
      ],
      edges: {
        actScene: [],
        sceneBeat: [],
        beat: [
          { id: "edge_hub_timer", fromBeatId: hubId, toBeatId: timerId },
          { id: "edge_timer_after", fromBeatId: timerId, toBeatId: afterId },
        ],
      },
      libraries: emptyStoryLibraries(),
      entityAttributeDefinitions: {
        story: [],
        act: [],
        scene: [{ machineName: "ticks", label: "Ticks", valueType: "integer" }],
        beat: [],
        character: [],
        location: [],
      },
      authoringMeta: { liveSetBeatsMigration: stamp },
    };

    const session = new StoryPlaySession(document, clock);
    expect(session.getViewModel().position.beatId).toBe(timerId);
    clock.advance(250);
    session.tick();
    expect(resolveAttributePath(session.getLiveState().attributes, attrKey)).toBe(1);
  });

  it("Live Set left by follow path hears its own beat.ended via beat listener", () => {
    const storyId = "story_bl_hub_ended";
    const actId = "act";
    const sceneId = "scene";
    const hubId = "hub";
    const awayId = "away";
    const { scene, libraries } = barSceneSet(sceneId);

    const document: StoryDocument = {
      formatVersion: 1,
      id: storyId,
      title: "Hub ended",
      version: "1.0.0",
      entry: { actId, sceneId, beatId: hubId },
      acts: [{ id: actId, name: "Act", order: 1 }],
      scenes: [{ id: sceneId, name: "Scene", entryBeatId: hubId, ...scene }],
      beats: [
        {
          id: hubId,
          sceneId,
          kind: "liveSet",
          title: "Hub",
          beatListeners: [
            {
              id: "bl_hub_ended",
              on: "beat.ended",
              when: { beatId: hubId },
              graph: {
                nodes: [
                  {
                    id: "n_fx",
                    type: "applyEffects",
                    effects: [{ op: "setFlag", key: "heard_hub_ended", value: true }],
                  },
                ],
                edges: [],
              },
            },
          ],
          body: {
            listeners: [
              {
                id: "lst_leave",
                on: "beat.entered",
                when: { beatId: hubId },
                graph: {
                  nodes: [
                    { id: "n_evt", type: "event" },
                    { id: "n_fp", type: "followPath", edgeId: "edge_hub_away" },
                  ],
                  edges: [{ id: "e1", source: "n_evt", target: "n_fp" }],
                },
              },
            ],
          },
        },
        {
          id: awayId,
          sceneId,
          kind: "narration",
          title: "Away",
          body: { text: "Left hub.", showContinue: true },
        },
      ],
      edges: {
        actScene: [],
        sceneBeat: [],
        beat: [{ id: "edge_hub_away", fromBeatId: hubId, toBeatId: awayId }],
      },
      libraries,
      authoringMeta: { liveSetBeatsMigration: stamp },
    };

    const session = new StoryPlaySession(document);
    expect(session.getLiveState().flags.get("heard_hub_ended")).toBe(true);
    expect(session.getViewModel().position.beatId).toBe(awayId);
  });

  it("does not run ended beat listeners when dispatch happens after beat.ended closed the window", () => {
    const actId = "act";
    const sceneId = "scene";
    const moveId = "move";
    const attrKey = `scenes.${sceneId}.fear`;
    const { setId, libraries } = barSceneSet(sceneId);

    const document: StoryDocument = {
      formatVersion: 1,
      id: "story_bl_post_window",
      title: "Post window",
      version: "1.0.0",
      entry: { actId, sceneId, beatId: moveId },
      acts: [{ id: actId, name: "Act", order: 1 }],
      scenes: [{ id: sceneId, name: "Scene", entryBeatId: moveId }],
      beats: [
        {
          id: moveId,
          sceneId,
          kind: "moveCharacter",
          title: "Move",
          body: { steps: [] },
          beatListeners: [
            {
              id: "bl_loc",
              on: "characterEnteredSetLocation",
              when: { characterId: "alice", setId, locationId: "booth_a" },
              graph: {
                nodes: [
                  {
                    id: "n_fx",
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
      edges: { actScene: [], sceneBeat: [], beat: [] },
      libraries,
      entityAttributeDefinitions: {
        story: [],
        act: [],
        scene: [{ machineName: "fear", label: "Fear", valueType: "integer" }],
        beat: [],
        character: [],
        location: [],
      },
      authoringMeta: { liveSetBeatsMigration: stamp },
    };

    const liveState = bootstrapLiveState(document);
    const window = new BeatActiveWindow();
    const ctx = {
      document,
      armedLiveSetBeatIds: new Set<string>(),
      currentBeatId: moveId,
      followPathSlot: new LiveSetFollowPathSlot(),
      beatActiveWindow: window,
      liveState,
    };

    window.beforeDispatch("beat.entered", { beatId: moveId });
    dispatchLiveSetSceneEvent(ctx, "beat.ended", { beatId: moveId });
    window.afterDispatch("beat.ended", { beatId: moveId });
    expect(window.activeBeatId).toBeNull();

    dispatchLiveSetSceneEvent(ctx, "characterEnteredSetLocation", {
      payload: { character: "alice", set: setId, location: "booth_a" },
    });
    expect(resolveAttributePath(liveState.attributes, attrKey)).toBeUndefined();
  });
});