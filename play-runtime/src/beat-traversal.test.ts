import {
  createCompleteLiveSetBeatsMigrationStamp,
  emptyStoryLibraries,
  type StoryDocument,
} from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { bootstrapLiveState } from "./live-state-bootstrap.js";
import { finishNonLiveSetBeat, listPassingOutgoingBeatEdges } from "./beat-traversal.js";
import { PlaytestError } from "./playtest-error.js";

function stampedNarrationDoc(): StoryDocument {
  const actId = "act";
  const sceneId = "scene";
  const beatId = "entry";
  return {
    formatVersion: 1,
    id: "story_br24",
    title: "BR-24",
    version: "1.0.0",
    entry: { actId, sceneId, beatId },
    acts: [{ id: actId, name: "Act", order: 1 }],
    scenes: [
      { id: sceneId, name: "Scene", entryBeatId: beatId, attachedSetIds: [], attachedCharacterIds: [] },
    ],
    beats: [
      {
        id: beatId,
        sceneId,
        kind: "narration",
        title: "Entry beat",
        body: { text: "Hello" },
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
}

describe("beat-traversal finishNonLiveSetBeat", () => {
  it("throws no_outgoing_beat_edge when zero passing edges", () => {
    const document = stampedNarrationDoc();
    const liveState = bootstrapLiveState(document);
    expect(() =>
      finishNonLiveSetBeat(document, "entry", "scene", "Entry beat", {
        liveState,
        enterBeat: () => {},
      }),
    ).toThrowError(
      expect.objectContaining<Partial<PlaytestError>>({
        code: "no_outgoing_beat_edge",
      }),
    );
  });

  it("enters the sole passing edge when count is one", () => {
    const document = stampedNarrationDoc();
    const choiceId = "choice";
    document.beats.push({
      id: choiceId,
      sceneId: "scene",
      kind: "choice",
      title: "Fork",
      body: { text: "Pick" },
    });
    document.edges.beat = [
      { id: "edge_entry_choice", fromBeatId: "entry", toBeatId: choiceId },
    ];
    const liveState = bootstrapLiveState(document);
    let entered: string | null = null;
    finishNonLiveSetBeat(document, "entry", "scene", "Entry beat", {
      liveState,
      enterBeat: (beatId) => {
        entered = beatId;
      },
    });
    expect(entered).toBe(choiceId);
  });

  it("passes edge effects to enterBeat for the sole passing edge", () => {
    const document = stampedNarrationDoc();
    const targetId = "target";
    document.beats.push({
      id: targetId,
      sceneId: "scene",
      kind: "narration",
      title: "Target",
      body: { text: "T" },
    });
    const effects = [{ op: "setFlag" as const, key: "done", value: true }];
    document.edges.beat = [
      {
        id: "edge_entry_target",
        fromBeatId: "entry",
        toBeatId: targetId,
        effects,
      },
    ];
    const liveState = bootstrapLiveState(document);
    let enteredEffects: unknown;
    finishNonLiveSetBeat(document, "entry", "scene", "Entry beat", {
      liveState,
      enterBeat: (_beatId, pathEffects) => {
        enteredEffects = pathEffects;
      },
    });
    expect(enteredEffects).toEqual(effects);
  });

  it("takes Else path with effects when no gated path passes", () => {
    const document = stampedNarrationDoc();
    const gatedTarget = "gated";
    const elseTarget = "else_target";
    document.beats.push(
      {
        id: gatedTarget,
        sceneId: "scene",
        kind: "narration",
        title: "Gated",
        body: { text: "" },
      },
      {
        id: elseTarget,
        sceneId: "scene",
        kind: "narration",
        title: "Else",
        body: { text: "" },
      },
    );
    const elseEffects = [{ op: "setFlag" as const, key: "via_else", value: true }];
    document.edges.beat = [
      {
        id: "edge_gated",
        fromBeatId: "entry",
        toBeatId: gatedTarget,
        gates: [{ op: "eq", source: "flag", key: "never", value: true }],
      },
      {
        id: "edge_else",
        fromBeatId: "entry",
        toBeatId: elseTarget,
        isElse: true,
        effects: elseEffects,
      },
    ];
    const liveState = bootstrapLiveState(document);
    let entered: string | null = null;
    let enteredEffects: unknown;
    finishNonLiveSetBeat(document, "entry", "scene", "Entry beat", {
      liveState,
      enterBeat: (beatId, pathEffects) => {
        entered = beatId;
        enteredEffects = pathEffects;
      },
    });
    expect(entered).toBe(elseTarget);
    expect(enteredEffects).toEqual(elseEffects);
  });

  it("throws ambiguous_beat_traversal when more than one passing edge", () => {
    const document = stampedNarrationDoc();
    document.beats.push(
      {
        id: "choice_a",
        sceneId: "scene",
        kind: "choice",
        title: "A",
        body: { text: "" },
      },
      {
        id: "choice_b",
        sceneId: "scene",
        kind: "choice",
        title: "B",
        body: { text: "" },
      },
    );
    document.edges.beat = [
      { id: "edge_a", fromBeatId: "entry", toBeatId: "choice_a" },
      { id: "edge_b", fromBeatId: "entry", toBeatId: "choice_b" },
    ];
    const liveState = bootstrapLiveState(document);
    expect(() =>
      finishNonLiveSetBeat(document, "entry", "scene", "Entry beat", {
        liveState,
        enterBeat: () => {},
      }),
    ).toThrowError(
      expect.objectContaining<Partial<PlaytestError>>({
        code: "ambiguous_beat_traversal",
      }),
    );
    expect(
      listPassingOutgoingBeatEdges(document, "entry", "scene", liveState),
    ).toHaveLength(2);
  });

  for (const kind of ["timer", "moveCharacter", "changeActiveSet"] as const) {
    it(`passes path effects to enterBeat for ${kind} beats`, () => {
      const document = stampedNarrationDoc();
      const fromId = "finish_beat";
      const targetId = "target_after_finish";
      document.beats[0]!.id = fromId;
      document.entry.beatId = fromId;
      document.scenes[0]!.entryBeatId = fromId;
      if (kind === "timer") {
        document.beats[0] = {
          id: fromId,
          sceneId: "scene",
          kind: "timer",
          title: "Wait",
          body: { durationMs: 100 },
        };
      } else if (kind === "moveCharacter") {
        document.beats[0] = {
          id: fromId,
          sceneId: "scene",
          kind: "moveCharacter",
          title: "Move",
          body: { steps: [] },
        };
      } else {
        document.beats[0] = {
          id: fromId,
          sceneId: "scene",
          kind: "changeActiveSet",
          title: "Cut",
          body: { setId: "set_a" },
        };
        document.scenes[0]!.attachedSetIds = ["set_a"];
        document.libraries.sets = [
          { id: "set_a", name: "Stage", title: "Stage", locations: [] },
        ];
      }
      document.beats.push({
        id: targetId,
        sceneId: "scene",
        kind: "narration",
        title: "Target",
        body: { text: "Done" },
      });
      const effects = [{ op: "setFlag" as const, key: `fx_${kind}`, value: true }];
      document.edges.beat = [
        { id: "edge_finish", fromBeatId: fromId, toBeatId: targetId, effects },
      ];
      const liveState = bootstrapLiveState(document);
      let received: unknown;
      finishNonLiveSetBeat(document, fromId, "scene", "Finish", {
        liveState,
        enterBeat: (_id, pathEffects) => {
          received = pathEffects;
        },
      });
      expect(received).toEqual(effects);
    });
  }
});