import {
  createCompleteLiveSetBeatsMigrationStamp,
  emptyStoryLibraries,
  type ListenerStateCondition,
  type StoryDocument,
} from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { evaluateListenerStateCondition } from "./listener-state-condition.js";
import { BeatActiveWindow, LiveSetFollowPathSlot } from "./live-set-dispatch-queue.js";
import { dispatchLiveSetSceneEvent } from "./live-set-listener-dispatcher.js";
import { bootstrapLiveState } from "./live-state-bootstrap.js";

function listenerWithCondition(
  stateCondition: ListenerStateCondition,
  flagKey = "bar_phase",
): StoryDocument {
  const actId = "act";
  const sceneId = "scene";
  const entryId = "entry";
  const hubId = "hub";
  return {
    formatVersion: 1,
    id: "story_cond",
    title: "Conditional",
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
            id: "rule_cond",
            on: "beat.entered",
            when: { beatId: entryId },
            stateCondition,
            graph: {
              nodes: [
                { id: "n_evt", type: "event" },
                {
                  id: "n_cond",
                  type: "stateCondition",
                  condition: stateCondition,
                },
                {
                  id: "n_fx",
                  type: "applyEffects",
                  effects: [{ op: "setFlag", key: "conditional_ran", value: true }],
                },
              ],
              edges: [
                { id: "e1", source: "n_evt", target: "n_cond" },
                { id: "e2", source: "n_cond", target: "n_fx" },
              ],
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
        body: { text: "Start." },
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
    libraries: {
      ...emptyStoryLibraries(),
      flags: [
        { key: flagKey, initial: 2 },
        { key: "conditional_ran", initial: false },
      ],
    },
    authoringMeta: {
      liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
        "2026-01-01T00:00:00.000Z",
      ),
    },
  };
}

describe("evaluateListenerStateCondition", () => {
  const notEqualsTwo: ListenerStateCondition = {
    op: "not",
    gate: { op: "eq", source: "flag", key: "bar_phase", value: 2 },
  };

  it("passes when flag does not equal the literal", () => {
    const liveState = bootstrapLiveState(listenerWithCondition(notEqualsTwo));
    liveState.flags.set("bar_phase", 1);
    expect(evaluateListenerStateCondition(notEqualsTwo, liveState)).toBe(true);
  });

  it("fails when flag equals the literal", () => {
    const liveState = bootstrapLiveState(listenerWithCondition(notEqualsTwo));
    expect(evaluateListenerStateCondition(notEqualsTwo, liveState)).toBe(false);
  });
});

describe("dispatchLiveSetSceneEvent listener state conditionals", () => {
  const notEqualsTwo: ListenerStateCondition = {
    op: "not",
    gate: { op: "eq", source: "flag", key: "bar_phase", value: 2 },
  };

  it("skips apply effects when state condition fails", () => {
    const document = listenerWithCondition(notEqualsTwo);
    const slot = new LiveSetFollowPathSlot();
    const liveState = bootstrapLiveState(document);

    dispatchLiveSetSceneEvent(
      {
        document,
        armedLiveSetBeatIds: new Set(["hub"]),
        currentBeatId: "entry",
        followPathSlot: slot,
        beatActiveWindow: new BeatActiveWindow(),
        liveState,
      },
      "beat.entered",
      { beatId: "entry" },
    );

    expect(liveState.flags.get("conditional_ran")).toBe(false);
  });

  it("runs apply effects when state condition passes", () => {
    const document = listenerWithCondition(notEqualsTwo);
    const slot = new LiveSetFollowPathSlot();
    const liveState = bootstrapLiveState(document);
    liveState.flags.set("bar_phase", 1);

    dispatchLiveSetSceneEvent(
      {
        document,
        armedLiveSetBeatIds: new Set(["hub"]),
        currentBeatId: "entry",
        followPathSlot: slot,
        beatActiveWindow: new BeatActiveWindow(),
        liveState,
      },
      "beat.entered",
      { beatId: "entry" },
    );

    expect(liveState.flags.get("conditional_ran")).toBe(true);
  });

  it("freezes the snapshot match set before effects change later eligibility", () => {
    const actId = "act";
    const sceneId = "scene";
    const entryId = "entry";
    const hubId = "hub";
    const whenOpen: ListenerStateCondition = {
      op: "eq",
      source: "flag",
      key: "phase_open",
      value: true,
    };
    const document: StoryDocument = {
      formatVersion: 1,
      id: "story_snap_cond",
      title: "Snap cond",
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
              id: "rule_open",
              on: "beat.entered",
              when: { beatId: entryId },
              stateCondition: whenOpen,
              graph: {
                nodes: [
                  { id: "o_evt", type: "event" },
                  {
                    id: "o_cond",
                    type: "stateCondition",
                    condition: whenOpen,
                  },
                  {
                    id: "o_fx",
                    type: "applyEffects",
                    effects: [{ op: "setFlag", key: "phase_open", value: false }],
                  },
                ],
                edges: [
                  { id: "oe1", source: "o_evt", target: "o_cond" },
                  { id: "oe2", source: "o_cond", target: "o_fx" },
                ],
              },
            },
            {
              id: "rule_closed",
              on: "beat.entered",
              when: { beatId: entryId },
              stateCondition: {
                op: "eq",
                source: "flag",
                key: "phase_open",
                value: false,
              },
              graph: {
                nodes: [
                  { id: "c_evt", type: "event" },
                  {
                    id: "c_cond",
                    type: "stateCondition",
                    condition: {
                      op: "eq",
                      source: "flag",
                      key: "phase_open",
                      value: false,
                    },
                  },
                  {
                    id: "c_fx",
                    type: "applyEffects",
                    effects: [{ op: "setFlag", key: "closed_marker", value: true }],
                  },
                ],
                edges: [
                  { id: "ce1", source: "c_evt", target: "c_cond" },
                  { id: "ce2", source: "c_cond", target: "c_fx" },
                ],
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
          body: { text: "Start." },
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
      libraries: {
        ...emptyStoryLibraries(),
        flags: [{ key: "phase_open", initial: true }],
      },
      authoringMeta: {
        liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
          "2026-01-01T00:00:00.000Z",
        ),
      },
    };

    const slot = new LiveSetFollowPathSlot();
    const liveState = bootstrapLiveState(document);

    dispatchLiveSetSceneEvent(
      {
        document,
        armedLiveSetBeatIds: new Set([hubId]),
        currentBeatId: entryId,
        followPathSlot: slot,
        beatActiveWindow: new BeatActiveWindow(),
        liveState,
      },
      "beat.entered",
      { beatId: entryId },
    );

    expect(liveState.flags.get("phase_open")).toBe(false);
    expect(liveState.flags.get("closed_marker")).toBeUndefined();
  });
});