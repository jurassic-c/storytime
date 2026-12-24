import type { StoryDocument } from "@storytime/schema";
import { describe, expect, it, vi } from "vitest";

import {
  applyEnterSet,
  applyLeaveSet,
  applyPlayStartForScene,
  createCharacterSetStageState,
  isCharacterPresentOnSet,
  readLocationSlotOnSet,
} from "./character-set-stage.js";
import { runReactionsForEvent, type ReactionRunnerContext } from "./reaction-runner.js";

function enterLeaveDocument(): StoryDocument {
  const storyId = "story_enter_leave";
  const actId = `${storyId}_act`;
  const sceneId = `${storyId}_scene`;
  const beatId = `${storyId}_beat`;

  return {
    formatVersion: 1,
    id: storyId,
    title: "Enter leave",
    version: "1.0.0",
    entry: { actId, sceneId, beatId },
    acts: [{ id: actId, title: "Act", order: 1 }],
    scenes: [
      {
        id: sceneId,
        title: "Scene",
        entryBeatId: beatId,
        attachedSetIds: ["diner_lobby"],
        activeSetId: "diner_lobby",
        attachedCharacterIds: ["alice"],
        characterSetPlayStart: {
          alice: { diner_lobby: { present: true, locationId: "counter_stool" } },
        },
      },
    ],
    beats: [
      {
        id: beatId,
        sceneId,
        kind: "narration",
        title: "Choreography",
        body: { text: "Stage." },
        reactions: [
          {
            on: "beat.entered",
            do: [{ op: "enterSet", characterId: "alice", setId: "diner_lobby" }],
          },
          {
            on: "beat.entered",
            do: [{ op: "leaveSet", characterId: "alice", setId: "diner_lobby" }],
          },
        ],
      },
    ],
    edges: {
      actScene: [{ id: `${storyId}_as`, fromActId: actId, toSceneId: sceneId }],
      sceneBeat: [{ id: `${storyId}_sb`, fromSceneId: sceneId, toBeatId: beatId }],
      beat: [],
    },
    libraries: {
      characters: [{ id: "alice", name: "Alice" }],
      sets: [
        {
          id: "diner_lobby",
          name: "Lobby",
          locations: [{ id: "counter_stool", name: "Counter stool" }],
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

describe("enterSet / leaveSet stage helpers", () => {
  it("enter is no-op when already present; leave clears slot and presence", () => {
    const state = createCharacterSetStageState();
    const doc = enterLeaveDocument();
    applyPlayStartForScene(doc, doc.entry.sceneId, state);

    expect(applyEnterSet(state, "alice", "diner_lobby")).toBe(false);
    expect(readLocationSlotOnSet(state, "alice", "diner_lobby")).toBe("counter_stool");

    expect(applyLeaveSet(state, "alice", "diner_lobby")).toBe(true);
    expect(isCharacterPresentOnSet(state, "alice", "diner_lobby")).toBe(false);
    expect(readLocationSlotOnSet(state, "alice", "diner_lobby")).toBeUndefined();
  });
});

describe("matchesEvent payload filters", () => {
  it("applies characterId and setId when filters on characterEnteredSet", () => {
    const document = enterLeaveDocument();
    document.beats[0]!.reactions = [
      {
        on: "characterEnteredSet",
        when: { characterId: "alice", setId: "diner_lobby" },
        do: [{ op: "revealContinue" }],
      },
      {
        on: "characterEnteredSet",
        when: { characterId: "bob" },
        do: [{ op: "startTimer", attachmentId: "missing" }],
      },
    ];

    let revealContinueRuns = 0;
    const ctx: ReactionRunnerContext = {
      document,
      getCurrentBeatId: () => document.entry.beatId,
      followBeatEdge: () => {},
      dispatchEvent: () => {},
      timerScheduler: {
        start: () => {},
        listRunning: () => [],
      } as ReactionRunnerContext["timerScheduler"],
      nowMs: () => 0,
      onAwaitingContinue: (resume) => {
        revealContinueRuns += 1;
        resume();
      },
      executeEnterSet: () => {},
      executeLeaveSet: () => {},
      executeMoveCharacterToLocation: () => {},
    };

    runReactionsForEvent(ctx, "characterEnteredSet", {
      payload: { character: "alice", set: "diner_lobby" },
    });
    expect(revealContinueRuns).toBe(1);

    revealContinueRuns = 0;
    runReactionsForEvent(ctx, "characterEnteredSet", {
      payload: { character: "alice", set: "other_set" },
    });
    expect(revealContinueRuns).toBe(0);
  });

  it("applies characterId and locationId when filters on characterEnteredSetLocation", () => {
    const document = enterLeaveDocument();
    document.beats[0]!.reactions = [
      {
        on: "characterEnteredSetLocation",
        when: { characterId: "bob", locationId: "booth_seat" },
        do: [{ op: "revealContinue" }],
      },
    ];

    let revealContinueRuns = 0;
    const ctx: ReactionRunnerContext = {
      document,
      getCurrentBeatId: () => document.entry.beatId,
      followBeatEdge: () => {},
      dispatchEvent: () => {},
      timerScheduler: {
        start: () => {},
        listRunning: () => [],
      } as ReactionRunnerContext["timerScheduler"],
      nowMs: () => 0,
      onAwaitingContinue: (resume) => {
        revealContinueRuns += 1;
        resume();
      },
      executeEnterSet: () => {},
      executeLeaveSet: () => {},
      executeMoveCharacterToLocation: () => {},
    };

    runReactionsForEvent(ctx, "characterEnteredSetLocation", {
      payload: { character: "bob", set: "booth_closeup", location: "booth_seat" },
    });
    expect(revealContinueRuns).toBe(1);

    revealContinueRuns = 0;
    runReactionsForEvent(ctx, "characterEnteredSetLocation", {
      payload: { character: "bob", set: "booth_closeup", location: "other" },
    });
    expect(revealContinueRuns).toBe(0);
  });
});