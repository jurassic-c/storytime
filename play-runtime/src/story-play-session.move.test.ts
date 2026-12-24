import type { StoryDocument } from "@storytime/schema";
import { describe, expect, it, vi } from "vitest";

import * as reactionRunner from "./reaction-runner.js";
import { StoryPlaySession } from "./story-play-session.js";

function moveDocument(): StoryDocument {
  const storyId = "story_move";
  const actId = `${storyId}_act`;
  const sceneId = `${storyId}_scene`;
  const entryBeatId = `${storyId}_entry`;

  return {
    formatVersion: 1,
    id: storyId,
    title: "Move",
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
        title: "Move Bob off-camera",
        body: { text: "Bob sits in the booth." },
        reactions: [
          {
            on: "beat.entered",
            do: [
              {
                op: "moveCharacterToLocation",
                characterId: "bob",
                setId: "booth_closeup",
                locationId: "booth_seat",
              },
            ],
          },
        ],
      },
    ],
    edges: {
      actScene: [{ id: `${storyId}_as`, fromActId: actId, toSceneId: sceneId }],
      sceneBeat: [{ id: `${storyId}_sb`, fromSceneId: sceneId, toBeatId: entryBeatId }],
      beat: [],
    },
    libraries: {
      characters: [
        { id: "alice", name: "Alice" },
        { id: "bob", name: "Bob" },
      ],
      sets: [
        {
          id: "diner_lobby",
          name: "Lobby",
          locations: [{ id: "counter_stool", name: "Stool" }],
        },
        {
          id: "booth_closeup",
          name: "Booth",
          locations: [{ id: "booth_seat", name: "Seat" }],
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

describe("StoryPlaySession moveCharacterToLocation", () => {
  it("auto-enters then emits characterEnteredSet before characterEnteredSetLocation (T-13)", () => {
    const spy = vi.spyOn(reactionRunner, "runReactionsForEvent");
    new StoryPlaySession(moveDocument());

    const eventNames = spy.mock.calls.map((call) => call[1]);
    const choreography = eventNames.filter(
      (event) =>
        event === "characterEnteredSet" || event === "characterEnteredSetLocation",
    );
    expect(choreography).toEqual([
      "characterEnteredSet",
      "characterEnteredSetLocation",
    ]);

    expect(
      eventNames.indexOf("characterEnteredSet"),
    ).toBeLessThan(eventNames.indexOf("characterEnteredSetLocation"));

    spy.mockRestore();
  });

  it("off-camera set move still emits location event (BR-15)", () => {
    const spy = vi.spyOn(reactionRunner, "runReactionsForEvent");
    new StoryPlaySession(moveDocument());

    const locationDispatch = spy.mock.calls.find(
      (call) => call[1] === "characterEnteredSetLocation",
    );
    expect(locationDispatch?.[2]).toEqual({
      payload: {
        character: "bob",
        set: "booth_closeup",
        location: "booth_seat",
      },
    });
    spy.mockRestore();
  });

  it("does not emit characterEnteredSetLocation when moving to same slot", () => {
    const document = moveDocument();
    document.scenes[0]!.characterSetPlayStart = {
      bob: {
        diner_lobby: { present: true, locationId: "counter_stool" },
      },
    };
    document.beats[0]!.reactions = [
      {
        on: "beat.entered",
        do: [
          {
            op: "moveCharacterToLocation",
            characterId: "bob",
            setId: "diner_lobby",
            locationId: "counter_stool",
          },
        ],
      },
    ];

    const spy = vi.spyOn(reactionRunner, "runReactionsForEvent");
    new StoryPlaySession(document);

    const locationEvents = spy.mock.calls.filter(
      (call) => call[1] === "characterEnteredSetLocation",
    );
    expect(locationEvents).toHaveLength(0);
    spy.mockRestore();
  });

  it("characterEnteredSet listener runs after slot is applied", () => {
    const document = moveDocument();
    document.beats[0]!.reactions = [
      {
        on: "beat.entered",
        do: [
          {
            op: "moveCharacterToLocation",
            characterId: "bob",
            setId: "booth_closeup",
            locationId: "booth_seat",
          },
        ],
      },
      {
        on: "characterEnteredSet",
        when: { characterId: "bob", setId: "booth_closeup" },
        do: [{ op: "revealContinue" }],
      },
    ];

    const session = new StoryPlaySession(document);
    expect(session.getViewModel().awaitingContinue).toBe(true);
  });
});