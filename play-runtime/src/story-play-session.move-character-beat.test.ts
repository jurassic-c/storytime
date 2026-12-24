import {
  createCompleteLiveSetBeatsMigrationStamp,
  type MoveStep,
  type StoryDocument,
} from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { StoryPlaySession } from "./story-play-session.js";

function moveBeatSceneDocument(
  steps: MoveStep[],
  options?: {
    stamp?: boolean;
    leftoverReaction?: boolean;
    withOutgoingEdge?: boolean;
  },
): StoryDocument {
  const storyId = "story_mv_beat";
  const actId = `${storyId}_act`;
  const sceneId = `${storyId}_scene`;
  const beatId = `${storyId}_beat`;
  const nextBeatId = `${storyId}_next`;

  const document: StoryDocument = {
    formatVersion: 1,
    id: storyId,
    title: "Move beat",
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
        attachedCharacterIds: ["alice", "bob"],
        characterSetPlayStart: {
          alice: { diner_lobby: { present: true } },
          bob: { diner_lobby: { present: false } },
        },
      },
    ],
    beats: [
      {
        id: beatId,
        sceneId,
        kind: "moveCharacter",
        title: "Choreography",
        body: { steps },
      },
      {
        id: nextBeatId,
        sceneId,
        kind: "narration",
        title: "After",
        body: { text: "Done." },
        ...(options?.leftoverReaction
          ? {
              reactions: [
                {
                  on: "beat.entered",
                  do: [{ op: "revealContinue" }],
                },
              ],
            }
          : {}),
      },
    ],
    edges: {
      actScene: [{ id: `${storyId}_as`, fromActId: actId, toSceneId: sceneId }],
      sceneBeat: [{ id: `${storyId}_sb`, fromSceneId: sceneId, toBeatId: beatId }],
      beat: options?.withOutgoingEdge
        ? [{ id: `${storyId}_edge`, fromBeatId: beatId, toBeatId: nextBeatId }]
        : [],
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

  if (options?.stamp ?? true) {
    document.authoringMeta = {
      liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
        "2026-01-01T00:00:00.000Z",
      ),
    };
  }

  return document;
}

describe("StoryPlaySession moveCharacter beat", () => {
  it("runs steps on enter and leaves Bob off stage before BR-24 hard-stop", () => {
    const session = new StoryPlaySession(
      moveBeatSceneDocument([
        { op: "enterSet", characterId: "bob", setId: "diner_lobby" },
        { op: "leaveSet", characterId: "bob", setId: "diner_lobby" },
      ]),
      undefined,
      { presentationAck: "immediate" },
    );
    const view = session.getViewModel();
    expect(view.stageCast.map((member) => member.characterName)).toEqual(["Alice"]);
    expect(view.phase).toBe("error");
    expect(view.errorMessage).toMatch(/no outgoing/i);
  });

  it("runs enter step when legacy reactions block conversion", () => {
    const document = moveBeatSceneDocument(
      [{ op: "enterSet", characterId: "bob", setId: "diner_lobby" }],
      { leftoverReaction: true, withOutgoingEdge: true },
    );
    delete document.authoringMeta;

    const session = new StoryPlaySession(document, undefined, {
      presentationAck: "immediate",
    });

    expect(session.getViewModel().stageCast.map((member) => member.characterId)).toContain(
      "bob",
    );
  });

  it("enters Bob, finishes with beat.ended semantics via BR-24, without duplicate enter", () => {
    const session = new StoryPlaySession(
      moveBeatSceneDocument([
        { op: "enterSet", characterId: "bob", setId: "diner_lobby" },
        { op: "enterSet", characterId: "bob", setId: "diner_lobby" },
      ]),
      undefined,
      { presentationAck: "immediate" },
    );

    expect(session.getViewModel().stageCast.map((member) => member.characterId)).toEqual([
      "alice",
      "bob",
    ]);
    expect(session.getViewModel().phase).toBe("error");
    expect(session.getViewModel().errorMessage).toMatch(/no outgoing/i);
  });

  it("applies leave and move-to-location steps in order", () => {
    const session = new StoryPlaySession(
      moveBeatSceneDocument([
        { op: "enterSet", characterId: "bob", setId: "diner_lobby" },
        {
          op: "moveCharacterToLocation",
          characterId: "bob",
          setId: "diner_lobby",
          locationId: "counter_stool",
        },
        { op: "leaveSet", characterId: "bob", setId: "diner_lobby" },
      ]),
      undefined,
      { presentationAck: "immediate" },
    );

    expect(session.getViewModel().stageCast.map((member) => member.characterId)).toEqual([
      "alice",
    ]);
    const bob = session
      .getViewModel()
      .stageCast.find((member) => member.characterId === "bob");
    expect(bob?.locationId).toBeUndefined();
  });
});