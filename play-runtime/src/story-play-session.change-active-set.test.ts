import {
  createCompleteLiveSetBeatsMigrationStamp,
  type StoryDocument,
} from "@storytime/schema";
import { describe, expect, it, vi } from "vitest";

import * as reactionRunner from "./reaction-runner.js";
import { PlaytestError } from "./playtest-error.js";
import { StoryPlaySession } from "./story-play-session.js";

function cutBeatDocument(): StoryDocument {
  const storyId = "story_cut";
  const actId = `${storyId}_act`;
  const sceneId = `${storyId}_scene`;
  const entryBeatId = `${storyId}_entry`;
  const cutBeatId = `${storyId}_cut`;
  const afterCutBeatId = `${storyId}_after_cut`;
  const edgeId = `${storyId}_edge_entry_cut`;
  const edgeCutToAfterId = `${storyId}_edge_cut_after`;

  return {
    formatVersion: 1,
    id: storyId,
    title: "Cut test",
    version: "1.0.0",
    entry: { actId, sceneId, beatId: entryBeatId },
    acts: [{ id: actId, title: "Act", order: 1 }],
    scenes: [
      {
        id: sceneId,
        title: "Lobby and booth",
        entryBeatId,
        attachedSetIds: ["diner_lobby", "booth_closeup"],
        activeSetId: "diner_lobby",
        attachedCharacterIds: ["alice"],
        characterSetPlayStart: {
          alice: {
            diner_lobby: { present: true, locationId: "counter_stool" },
            booth_closeup: { present: true, locationId: "booth_seat" },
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
        body: { text: "Before cut." },
        reactions: [
          {
            on: "beat.entered",
            do: [{ op: "followEdge", edgeId }],
          },
        ],
      },
      {
        id: cutBeatId,
        sceneId,
        kind: "changeActiveSet",
        title: "Cut to booth",
        body: { setId: "booth_closeup" },
        reactions: [
          {
            on: "characterEnteredSet",
            do: [{ op: "followEdge", edgeId: "ignored" }],
          },
        ],
      },
      {
        id: afterCutBeatId,
        sceneId,
        kind: "narration",
        title: "After cut",
        body: { text: "After the cut." },
      },
    ],
    edges: {
      actScene: [{ id: `${storyId}_as`, fromActId: actId, toSceneId: sceneId }],
      sceneBeat: [{ id: `${storyId}_sb`, fromSceneId: sceneId, toBeatId: entryBeatId }],
      beat: [
        { id: edgeId, fromBeatId: entryBeatId, toBeatId: cutBeatId },
        { id: edgeCutToAfterId, fromBeatId: cutBeatId, toBeatId: afterCutBeatId },
      ],
    },
    libraries: {
      characters: [{ id: "alice", name: "Alice" }],
      sets: [
        {
          id: "diner_lobby",
          name: "Diner lobby",
          locations: [{ id: "counter_stool", name: "Counter stool" }],
        },
        {
          id: "booth_closeup",
          name: "Booth close-up",
          locations: [{ id: "booth_seat", name: "Booth seat" }],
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

function cutAsSceneEntryDocument(): StoryDocument {
  const storyId = "story_cut_entry";
  const actId = `${storyId}_act`;
  const sceneId = `${storyId}_scene`;
  const cutBeatId = `${storyId}_cut`;
  const afterCutBeatId = `${storyId}_after_cut`;

  return {
    formatVersion: 1,
    id: storyId,
    title: "Cut entry",
    version: "1.0.0",
    entry: { actId, sceneId, beatId: cutBeatId },
    acts: [{ id: actId, title: "Act", order: 1 }],
    scenes: [
      {
        id: sceneId,
        title: "Opens on booth cut",
        entryBeatId: cutBeatId,
        attachedSetIds: ["diner_lobby", "booth_closeup"],
        activeSetId: "diner_lobby",
        attachedCharacterIds: ["alice"],
        characterSetPlayStart: {
          alice: {
            diner_lobby: { present: true, locationId: "counter_stool" },
            booth_closeup: { present: true, locationId: "booth_seat" },
          },
        },
      },
    ],
    beats: [
      {
        id: cutBeatId,
        sceneId,
        kind: "changeActiveSet",
        title: "Cut to booth",
        body: { setId: "booth_closeup" },
        reactions: [
          {
            on: "beat.entered",
            do: [{ op: "followEdge", edgeId: "ignored" }],
          },
        ],
      },
      {
        id: afterCutBeatId,
        sceneId,
        kind: "narration",
        title: "After cut",
        body: { text: "After the cut." },
      },
    ],
    edges: {
      actScene: [{ id: `${storyId}_as`, fromActId: actId, toSceneId: sceneId }],
      sceneBeat: [{ id: `${storyId}_sb`, fromSceneId: sceneId, toBeatId: cutBeatId }],
      beat: [
        {
          id: `${storyId}_edge_cut_after`,
          fromBeatId: cutBeatId,
          toBeatId: afterCutBeatId,
        },
      ],
    },
    libraries: {
      characters: [{ id: "alice", name: "Alice" }],
      sets: [
        {
          id: "diner_lobby",
          name: "Diner lobby",
          locations: [{ id: "counter_stool", name: "Counter stool" }],
        },
        {
          id: "booth_closeup",
          name: "Booth close-up",
          locations: [{ id: "booth_seat", name: "Booth seat" }],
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

describe("StoryPlaySession changeActiveSet", () => {
  it("applies play-start then silent cut when the scene entry beat is changeActiveSet", () => {
    const spy = vi.spyOn(reactionRunner, "runReactionsForEvent");
    const document = cutAsSceneEntryDocument();
    const session = new StoryPlaySession(document);

    expect(session.getViewModel().position.beatId).toMatch(/_after_cut$/);
    expect(session.getViewModel().stageActiveSetName).toBe("Booth close-up");
    expect(session.getViewModel().stageCast).toEqual([
      {
        characterId: "alice",
        characterName: "Alice",
        locationId: "booth_seat",
        locationName: "Booth seat",
      },
    ]);

    const events = spy.mock.calls.map((call) => call[1] as string);
    expect(events.filter((event) => event === "beat.entered")).toHaveLength(1);
    const characterSetEvents = events.filter(
      (event) =>
        event === "characterEnteredSet" ||
        event === "characterLeftSet" ||
        event === "characterEnteredSetLocation",
    );
    expect(characterSetEvents).toEqual([]);

    spy.mockRestore();
  });

  it("switches runtime active set without character set events and keeps presence maps", () => {
    const spy = vi.spyOn(reactionRunner, "runReactionsForEvent");
    const document = cutBeatDocument();
    const session = new StoryPlaySession(document);

    session.continue();
    expect(session.getViewModel().position.beatId).toMatch(/_after_cut$/);
    expect(session.getViewModel().stageActiveSetName).toBe("Booth close-up");
    expect(session.getViewModel().stageCast).toEqual([
      {
        characterId: "alice",
        characterName: "Alice",
        locationId: "booth_seat",
        locationName: "Booth seat",
      },
    ]);

    const characterSetEvents = spy.mock.calls
      .map((call) => call[1] as string)
      .filter(
        (event) =>
          event === "characterEnteredSet" ||
          event === "characterLeftSet" ||
          event === "characterEnteredSetLocation",
      );
    expect(characterSetEvents).toEqual([]);

    spy.mockRestore();
  });

  it("applies clear and set overrides on cut without emitting character set events", () => {
    const document = cutBeatDocument();
    const cutBeat = document.beats.find((beat) => beat.kind === "changeActiveSet")!;
    cutBeat.body = {
      setId: "booth_closeup",
      characterLocationOverrides: {
        alice: null,
      },
    };
    document.libraries.sets?.forEach((set) => {
      if (set.id === "booth_closeup") {
        set.locations = [
          { id: "booth_seat", name: "Booth seat" },
          { id: "window_side", name: "Window side" },
        ];
      }
    });

    const session = new StoryPlaySession(document);
    session.continue();

    expect(session.getViewModel().stageCast).toEqual([
      {
        characterId: "alice",
        characterName: "Alice",
      },
    ]);
  });

  it("hard-stops after applying cut when no outgoing edge exists", () => {
    const document = cutBeatDocument();
    const cutBeatId = document.beats.find((beat) => beat.kind === "changeActiveSet")!.id;
    document.edges.beat = document.edges.beat.filter(
      (edge) => edge.fromBeatId !== cutBeatId,
    );
    const entry = document.beats.find((beat) => beat.id === document.entry.beatId)!;
    entry.reactions = [
      {
        on: "beat.entered",
        do: [{ op: "revealContinue" }, { op: "followEdge", edgeId: `${document.id}_edge_entry_cut` }],
      },
    ];

    const session = new StoryPlaySession(document);
    try {
      session.continue();
    } catch (error) {
      expect(error).toBeInstanceOf(PlaytestError);
    }

    expect(session.getViewModel().phase).toBe("error");
    expect(session.getViewModel().stageActiveSetName).toBe("Booth close-up");
  });

  it("auto-advances along lexicographically smallest outgoing edge when several exist", () => {
    const document = cutBeatDocument();
    const cutBeatId = document.beats.find((beat) => beat.kind === "changeActiveSet")!.id;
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
      { id: "z_edge", fromBeatId: cutBeatId, toBeatId: branchB },
      { id: "a_edge", fromBeatId: cutBeatId, toBeatId: branchA },
    );

    const session = new StoryPlaySession(document);
    session.continue();

    expect(session.getViewModel().position.beatId).toBe(branchA);
  });

  it("hard-stops converted change active set when more than one outgoing edge passes", () => {
    const document = cutBeatDocument();
    document.authoringMeta = {
      liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
        "2026-01-01T00:00:00.000Z",
      ),
    };
    for (const beat of document.beats) {
      delete beat.reactions;
    }
    const entryBeatId = document.entry.beatId;
    const entry = document.beats.find((beat) => beat.id === entryBeatId)!;
    entry.body = { text: "Hold for cut.", showContinue: true };

    const cutBeatId = document.beats.find((beat) => beat.kind === "changeActiveSet")!.id;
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
    expect(session.getViewModel().awaitingContinue).toBe(true);
    session.continue();

    expect(session.getViewModel().phase).toBe("error");
    expect(session.getViewModel().errorMessage).toMatch(/more than one outgoing path/i);
  });
});