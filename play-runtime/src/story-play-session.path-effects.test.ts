import {
  createCompleteLiveSetBeatsMigrationStamp,
  emptyStoryLibraries,
  type StoryDocument,
} from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { FakeClock } from "./clock.js";
import { PLAYTEST_NO_AVAILABLE_CHOICE_OPTION_MESSAGE } from "./playtest-error.js";
import { StoryPlaySession } from "./story-play-session.js";

function stampedDoc(storyId: string): StoryDocument {
  return {
    formatVersion: 1,
    id: storyId,
    title: "Path FX",
    version: "1.0.0",
    entry: { actId: "act", sceneId: "scene", beatId: "entry" },
    acts: [{ id: "act", name: "Act", order: 1 }],
    scenes: [
      { id: "scene", name: "Scene", entryBeatId: "entry", attachedSetIds: [], attachedCharacterIds: [] },
    ],
    beats: [
      {
        id: "entry",
        sceneId: "scene",
        kind: "narration",
        title: "Entry",
        body: { text: "Hi", showContinue: true },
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

describe("StoryPlaySession path effects and Else traversal", () => {
  it("applies legacy timer auto-advance path effects", () => {
    const clock = new FakeClock(0);
    const document = stampedDoc("legacy_timer_fx");
    document.beats = [
      {
        id: "timer",
        sceneId: "scene",
        kind: "timer",
        title: "Wait",
        body: { durationMs: 500 },
      },
      {
        id: "next",
        sceneId: "scene",
        kind: "narration",
        title: "Next",
        body: { text: "After" },
      },
    ];
    document.entry.beatId = "timer";
    document.scenes[0]!.entryBeatId = "timer";
    document.edges.beat = [
      {
        id: "edge",
        fromBeatId: "timer",
        toBeatId: "next",
        effects: [{ op: "setFlag", key: "timer_path", value: true }],
      },
    ];
    document.authoringMeta = undefined;

    const session = new StoryPlaySession(document, clock);
    clock.advance(500);
    session.tick();
    expect(session.getLiveState().flags.get("timer_path")).toBe(true);
    expect(session.getViewModel().position.beatId).toBe("next");
  });

  it("applies path effects before target onEnter", () => {
    const clock = new FakeClock(0);
    const document = stampedDoc("on_enter_order");
    document.beats.push(
      {
        id: "fork",
        sceneId: "scene",
        kind: "narration",
        title: "Fork",
        body: { text: "Fork", showContinue: true },
      },
      {
        id: "target",
        sceneId: "scene",
        kind: "narration",
        title: "Target",
        body: { text: "Target" },
        onEnter: [{ op: "setFlag", key: "order", value: "onEnter" }],
      },
    );
    document.edges.beat = [
      { id: "e1", fromBeatId: "entry", toBeatId: "fork" },
      {
        id: "e2",
        fromBeatId: "fork",
        toBeatId: "target",
        effects: [{ op: "setFlag", key: "order", value: "path" }],
      },
    ];
    const session = new StoryPlaySession(document, clock);
    session.continue();
    session.continue();
    // Both write the same flag: the last writer wins, so "onEnter" proves path effects ran first.
    expect(session.getLiveState().flags.get("order")).toBe("onEnter");
  });

  it("does not apply Else path effects when a gated path passes", () => {
    const clock = new FakeClock(0);
    const document = stampedDoc("else_skipped");
    document.beats.push({
      id: "fork",
      sceneId: "scene",
      kind: "narration",
      title: "Fork",
      body: { text: "Fork", showContinue: true },
    });
    document.edges.beat = [
      { id: "e1", fromBeatId: "entry", toBeatId: "fork" },
      {
        id: "e_good",
        fromBeatId: "fork",
        toBeatId: "entry",
        gates: [{ op: "eq", source: "flag", key: "take_good", value: true }],
        effects: [{ op: "setFlag", key: "good_applied", value: true }],
      },
      {
        id: "e_else",
        fromBeatId: "fork",
        toBeatId: "entry",
        isElse: true,
        effects: [{ op: "setFlag", key: "else_applied", value: true }],
      },
    ];
    document.libraries.flags = [{ key: "take_good", initial: true }];
    const session = new StoryPlaySession(document, clock);
    session.continue();
    session.continue();
    expect(session.getLiveState().flags.get("good_applied")).toBe(true);
    expect(session.getLiveState().flags.get("else_applied")).toBeUndefined();
  });

  it("hard-stops with no_available_choice_option when all choice options are gated out", () => {
    const clock = new FakeClock(0);
    const document = stampedDoc("all_gated_choice");
    document.beats = [
      {
        id: "choice",
        sceneId: "scene",
        kind: "choice",
        title: "Pick",
        body: { text: "?" },
      },
    ];
    document.entry.beatId = "choice";
    document.scenes[0]!.entryBeatId = "choice";
    document.edges.beat = [
      {
        id: "opt",
        fromBeatId: "choice",
        toBeatId: "choice",
        kind: "choice",
        label: "A",
        gates: [{ op: "eq", source: "flag", key: "nope", value: true }],
      },
    ];
    document.libraries.flags = [{ key: "nope", initial: false }];
    const session = new StoryPlaySession(document, clock);
    const view = session.getViewModel();
    expect(view.phase).toBe("error");
    expect(view.errorMessage).toBe(PLAYTEST_NO_AVAILABLE_CHOICE_OPTION_MESSAGE);
  });

  it("throws ambiguous_beat_traversal when two gated paths pass", () => {
    const clock = new FakeClock(0);
    const document = stampedDoc("ambiguous");
    document.beats.push({
      id: "fork",
      sceneId: "scene",
      kind: "narration",
      title: "Fork",
      body: { text: "Fork", showContinue: true },
    });
    document.edges.beat = [
      { id: "e1", fromBeatId: "entry", toBeatId: "fork" },
      { id: "a", fromBeatId: "fork", toBeatId: "entry" },
      { id: "b", fromBeatId: "fork", toBeatId: "entry" },
    ];
    const session = new StoryPlaySession(document, clock);
    session.continue();
    session.continue();
    const view = session.getViewModel();
    expect(view.phase).toBe("error");
    expect(view.errorMessage).toContain("more than one outgoing path");
  });
});