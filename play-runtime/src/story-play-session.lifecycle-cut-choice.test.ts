import {
  createCompleteLiveSetBeatsMigrationStamp,
  type StoryDocument,
} from "@storytime/schema";
import { describe, expect, it, vi } from "vitest";

import { FakeClock } from "./clock.js";
import { createReferenceCrossSceneChoiceDocument } from "./fixtures/reference-cross-scene-document.js";
import { PlaytestError } from "./playtest-error.js";
import { StoryPlaySession } from "./story-play-session.js";

function convertedTimerToChoiceBranchDocument(storyId = "story_choice_lifecycle"): StoryDocument {
  const actId = `${storyId}_act`;
  const scene1Id = `${storyId}_scene_1`;
  const scene2Id = `${storyId}_scene_2`;
  const entryBeatId = `${storyId}_entry`;
  const timerBeatId = `${storyId}_timer`;
  const choiceBeatId = `${storyId}_choice`;
  const scene2EntryId = `${storyId}_s2_entry`;
  const edgeAId = `${storyId}_edge_a`;

  return {
    formatVersion: 1,
    id: storyId,
    title: "Choice lifecycle",
    version: "1.0.0",
    authoringMeta: {
      liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
        "2026-01-01T00:00:00.000Z",
      ),
    },
    entry: { actId, sceneId: scene1Id, beatId: entryBeatId },
    acts: [{ id: actId, title: "Act", order: 1 }],
    scenes: [
      {
        id: scene1Id,
        title: "Scene 1",
        entryBeatId,
        attachedSetIds: [],
        activeSetId: "",
        attachedCharacterIds: [],
      },
      {
        id: scene2Id,
        title: "Scene 2",
        entryBeatId: scene2EntryId,
      },
    ],
    beats: [
      {
        id: entryBeatId,
        sceneId: scene1Id,
        kind: "narration",
        title: "Entry beat",
        body: { text: "Hold before the timer.", showContinue: true },
      },
      {
        id: timerBeatId,
        sceneId: scene1Id,
        kind: "timer",
        title: "Countdown",
        body: { durationMs: 100 },
      },
      {
        id: choiceBeatId,
        sceneId: scene1Id,
        kind: "choice",
        title: "Choice beat",
        body: {},
      },
      {
        id: scene2EntryId,
        sceneId: scene2Id,
        kind: "narration",
        title: "Scene 2 entry",
        body: { text: "You took the alley.", showContinue: true },
      },
    ],
    edges: {
      actScene: [
        { id: `${storyId}_as1`, fromActId: actId, toSceneId: scene1Id },
        { id: `${storyId}_as2`, fromActId: actId, toSceneId: scene2Id },
      ],
      sceneBeat: [
        { id: `${storyId}_sb1`, fromSceneId: scene1Id, toBeatId: entryBeatId },
        { id: `${storyId}_sb2`, fromSceneId: scene2Id, toBeatId: scene2EntryId },
      ],
      beat: [
        { id: `${storyId}_e_entry_timer`, fromBeatId: entryBeatId, toBeatId: timerBeatId },
        { id: `${storyId}_e_timer_choice`, fromBeatId: timerBeatId, toBeatId: choiceBeatId },
        {
          id: edgeAId,
          fromBeatId: choiceBeatId,
          toBeatId: scene2EntryId,
          kind: "choice",
          label: "A",
        },
      ],
    },
    libraries: {
      characters: [],
      sets: [],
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

function landOnConvertedChoiceBeat(
  session: StoryPlaySession,
  clock: FakeClock,
  durationMs: number,
): void {
  session.continue();
  clock.advance(durationMs);
  session.tick();
}

function convertedCutPlayDocument(): StoryDocument {
  const storyId = "story_cut_lifecycle";
  const actId = `${storyId}_act`;
  const sceneId = `${storyId}_scene`;
  const entryBeatId = `${storyId}_entry`;
  const cutBeatId = `${storyId}_cut`;
  const afterCutBeatId = `${storyId}_after`;

  return {
    formatVersion: 1,
    id: storyId,
    title: "Cut lifecycle",
    version: "1.0.0",
    authoringMeta: {
      liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
        "2026-01-01T00:00:00.000Z",
      ),
    },
    entry: { actId, sceneId, beatId: entryBeatId },
    acts: [{ id: actId, title: "Act", order: 1 }],
    scenes: [
      {
        id: sceneId,
        title: "Scene",
        entryBeatId,
        attachedSetIds: ["lobby", "booth"],
        activeSetId: "lobby",
        attachedCharacterIds: ["alice"],
        characterSetPlayStart: {
          alice: {
            lobby: { present: true, locationId: "counter" },
            booth: { present: true, locationId: "seat" },
          },
        },
      },
    ],
    beats: [
      {
        id: entryBeatId,
        sceneId,
        kind: "narration",
        title: "Opening",
        body: { text: "Before cut.", showContinue: true },
      },
      {
        id: cutBeatId,
        sceneId,
        kind: "changeActiveSet",
        title: "Cut to booth",
        body: { setId: "booth" },
      },
      {
        id: afterCutBeatId,
        sceneId,
        kind: "narration",
        title: "After cut",
        body: { text: "After cut lands here.", showContinue: true },
      },
    ],
    edges: {
      actScene: [{ id: `${storyId}_as`, fromActId: actId, toSceneId: sceneId }],
      sceneBeat: [{ id: `${storyId}_sb`, fromSceneId: sceneId, toBeatId: entryBeatId }],
      beat: [
        { id: `${storyId}_e_cut`, fromBeatId: entryBeatId, toBeatId: cutBeatId },
        { id: `${storyId}_cut_after`, fromBeatId: cutBeatId, toBeatId: afterCutBeatId },
      ],
    },
    libraries: {
      characters: [{ id: "alice", name: "Alice" }],
      sets: [
        {
          id: "lobby",
          name: "Lobby",
          locations: [{ id: "counter", name: "Counter" }],
        },
        {
          id: "booth",
          name: "Booth",
          locations: [{ id: "seat", name: "Seat" }],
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

function landOnChoiceBeat(session: StoryPlaySession, clock: FakeClock, durationMs: number): void {
  clock.advance(durationMs);
  session.tick();
}

describe("StoryPlaySession lifecycle cut and choice", () => {
  it("dispatches beat.entered and beat.ended on a converted change active set beat", () => {
    const document = convertedCutPlayDocument();
    const cutBeatId = `${document.id}_cut`;
    const session = new StoryPlaySession(document);
    const dispatched: Array<{ event: string; beatId?: string }> = [];
    const original = (
      session as unknown as {
        dispatchEvent: (event: string, context?: { beatId?: string }) => void;
      }
    ).dispatchEvent.bind(session);
    const recordSpy = vi.spyOn(
      session as unknown as {
        dispatchEvent: (event: string, context?: { beatId?: string }) => void;
      },
      "dispatchEvent",
    );
    recordSpy.mockImplementation((event, context) => {
      dispatched.push({ event, beatId: context?.beatId });
      return original(event, context);
    });

    expect(session.getViewModel().awaitingContinue).toBe(true);
    session.continue();

    const cutEntered = dispatched.find(
      (item) => item.event === "beat.entered" && item.beatId === cutBeatId,
    );
    const cutEnded = dispatched.find(
      (item) => item.event === "beat.ended" && item.beatId === cutBeatId,
    );
    expect(cutEntered).toBeDefined();
    expect(cutEnded).toBeDefined();
    expect(dispatched.indexOf(cutEntered!)).toBeLessThan(dispatched.indexOf(cutEnded!));

    expect(session.getViewModel().narrationText).toMatch(/after cut lands here/i);
    recordSpy.mockRestore();
  });

  it("hard-stops converted cut when more than one outgoing edge passes gates", () => {
    const document = convertedCutPlayDocument();
    const cutBeatId = `${document.id}_cut`;
    const branchA = `${document.id}_branch_a`;
    const branchB = `${document.id}_branch_b`;
    document.beats.push(
      {
        id: branchA,
        sceneId: document.entry.sceneId,
        kind: "narration",
        title: "Branch A",
        body: { text: "A" },
      },
      {
        id: branchB,
        sceneId: document.entry.sceneId,
        kind: "narration",
        title: "Branch B",
        body: { text: "B" },
      },
    );
    document.edges.beat = document.edges.beat.filter((edge) => edge.fromBeatId !== cutBeatId);
    document.edges.beat.push(
      { id: "edge_a", fromBeatId: cutBeatId, toBeatId: branchA },
      { id: "edge_b", fromBeatId: cutBeatId, toBeatId: branchB },
    );

    const session = new StoryPlaySession(document);
    session.continue();

    expect(session.getViewModel().phase).toBe("error");
    expect(session.getViewModel().errorMessage).toMatch(/more than one outgoing path/i);
  });

  it("dispatches beat.ended for the choice beat before the target beat enters", () => {
    const clock = new FakeClock(0);
    const document = convertedTimerToChoiceBranchDocument();
    const choiceBeatId = `${document.id}_choice`;
    const session = new StoryPlaySession(document, clock);
    const dispatched: Array<{ event: string; beatId?: string }> = [];
    const original = (
      session as unknown as {
        dispatchEvent: (event: string, context?: { beatId?: string }) => void;
      }
    ).dispatchEvent.bind(session);
    const recordSpy = vi.spyOn(
      session as unknown as {
        dispatchEvent: (event: string, context?: { beatId?: string }) => void;
      },
      "dispatchEvent",
    );
    recordSpy.mockImplementation((event, context) => {
      dispatched.push({ event, beatId: context?.beatId });
      return original(event, context);
    });

    landOnConvertedChoiceBeat(session, clock, 100);
    const edgeAId = `${document.id}_edge_a`;
    session.selectPath(edgeAId);

    const scene2EntryId = `${document.id}_s2_entry`;
    const choiceEndedIndex = dispatched.findIndex(
      (item) => item.event === "beat.ended" && item.beatId === choiceBeatId,
    );
    const scene2EnteredIndex = dispatched.findIndex(
      (item) => item.event === "beat.entered" && item.beatId === scene2EntryId,
    );
    expect(choiceEndedIndex).toBeGreaterThanOrEqual(0);
    expect(scene2EnteredIndex).toBeGreaterThan(choiceEndedIndex);

    recordSpy.mockRestore();
  });

  it("does not throw when legacy choice selectPath omits converted-only beat.ended ordering", () => {
    const clock = new FakeClock(0);
    const document = createReferenceCrossSceneChoiceDocument("legacy_choice", {
      durationMs: 50,
    });
    delete document.authoringMeta;
    const session = new StoryPlaySession(document, clock);
    landOnChoiceBeat(session, clock, 50);
    expect(() => session.selectPath(`${document.id}_edge_a`)).not.toThrow(PlaytestError);
  });
});