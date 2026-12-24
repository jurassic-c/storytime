import type { StoryDocument } from "@storytime/schema";
import { describe, expect, it, vi } from "vitest";

import * as reactionRunner from "./reaction-runner.js";
import { StoryPlaySession } from "./story-play-session.js";

function choreographyDocument(): StoryDocument {
  const storyId = "story_choreo";
  const actId = `${storyId}_act`;
  const sceneId = `${storyId}_scene`;
  const entryBeatId = `${storyId}_entry`;
  const leaveBeatId = `${storyId}_leave`;

  return {
    formatVersion: 1,
    id: storyId,
    title: "Choreo",
    version: "1.0.0",
    entry: { actId, sceneId, beatId: entryBeatId },
    acts: [{ id: actId, title: "Act", order: 1 }],
    scenes: [
      {
        id: sceneId,
        title: "Scene",
        entryBeatId,
        attachedSetIds: ["diner_lobby", "booth_closeup"],
        activeSetId: "diner_lobby",
        attachedCharacterIds: ["alice", "bob"],
        characterSetPlayStart: {
          alice: { diner_lobby: { present: true } },
          bob: { diner_lobby: { present: false } },
        },
      },
    ],
    beats: [
      {
        id: entryBeatId,
        sceneId,
        kind: "narration",
        title: "Enter Bob",
        body: { text: "Bob walks in." },
        reactions: [
          {
            on: "beat.entered",
            do: [{ op: "enterSet", characterId: "bob", setId: "diner_lobby" }],
          },
        ],
      },
      {
        id: leaveBeatId,
        sceneId,
        kind: "narration",
        title: "Leave Bob",
        body: { text: "Bob leaves." },
        reactions: [
          {
            on: "beat.entered",
            do: [{ op: "leaveSet", characterId: "bob", setId: "diner_lobby" }],
          },
        ],
      },
    ],
    edges: {
      actScene: [{ id: `${storyId}_as`, fromActId: actId, toSceneId: sceneId }],
      sceneBeat: [{ id: `${storyId}_sb`, fromSceneId: sceneId, toBeatId: entryBeatId }],
      beat: [
        {
          id: `${storyId}_edge_to_leave`,
          fromBeatId: entryBeatId,
          toBeatId: leaveBeatId,
        },
      ],
    },
    libraries: {
      characters: [
        { id: "alice", name: "Alice" },
        { id: "bob", name: "Bob" },
      ],
      sets: [
        { id: "diner_lobby", name: "Lobby", locations: [] },
        { id: "booth_closeup", name: "Booth", locations: [] },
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

describe("StoryPlaySession enter / leave set", () => {
  it("enter emits characterEnteredSet once; leave clears slot and emits characterLeftSet", () => {
    const spy = vi.spyOn(reactionRunner, "runReactionsForEvent");
    const document = choreographyDocument();

    const storyId = document.id;
    const session = new StoryPlaySession(document);

    const enteredCalls = spy.mock.calls.filter(
      (call) =>
        call[1] === "characterEnteredSet" &&
        (call[2] as { payload?: { character?: string } } | undefined)?.payload?.character ===
          "bob",
    );
    expect(enteredCalls).toHaveLength(1);

    const castBeforeLeave = session.getViewModel().stageCast.map((m) => m.characterId);
    expect(castBeforeLeave).toContain("bob");

    spy.mockClear();
    session.selectPath(`${storyId}_edge_to_leave`);

    const leftCalls = spy.mock.calls.filter((call) => call[1] === "characterLeftSet");
    expect(leftCalls).toHaveLength(1);
    expect(session.getViewModel().stageCast.map((m) => m.characterId)).not.toContain("bob");

    spy.mockRestore();
  });

  it("does not emit characterEnteredSet when enterSet is a no-op (already present)", () => {
    const document = choreographyDocument();
    document.beats[0]!.reactions = [
      {
        on: "beat.entered",
        do: [{ op: "enterSet", characterId: "alice", setId: "diner_lobby" }],
      },
    ];

    const spy = vi.spyOn(reactionRunner, "runReactionsForEvent");
    new StoryPlaySession(document);

    const entered = spy.mock.calls.filter((call) => call[1] === "characterEnteredSet");
    expect(entered).toHaveLength(0);
    spy.mockRestore();
  });
});