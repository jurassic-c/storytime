import {
  createCompleteLiveSetBeatsMigrationStamp,
  type StoryDocument,
} from "@storytime/schema";
import { describe, expect, it, vi } from "vitest";

import { FakeClock } from "./clock.js";
import { StoryPlaySession } from "./story-play-session.js";

function entryShowContinueTimerChoiceDocument(storyId = "story_sp_timer_vm"): StoryDocument {
  const actId = `${storyId}_act`;
  const sceneId = `${storyId}_scene`;
  const entryBeatId = `${storyId}_entry`;
  const timerBeatId = `${storyId}_timer`;
  const choiceBeatId = `${storyId}_choice`;

  return {
    formatVersion: 1,
    id: storyId,
    title: "Timer VM",
    version: "1.0.0",
    entry: { actId, sceneId, beatId: entryBeatId },
    acts: [{ id: actId, title: "Act", order: 1 }],
    scenes: [
      {
        id: sceneId,
        title: "Scene",
        entryBeatId,
        attachedSetIds: [],
        activeSetId: "",
        attachedCharacterIds: [],
      },
    ],
    beats: [
      {
        id: entryBeatId,
        sceneId,
        kind: "narration",
        title: "Entry beat",
        body: { text: "The bridge is watched tonight.", showContinue: true },
      },
      {
        id: timerBeatId,
        sceneId,
        kind: "timer",
        title: "Countdown",
        body: { durationMs: 4_000 },
      },
      {
        id: choiceBeatId,
        sceneId,
        kind: "choice",
        title: "Choice beat",
        body: {},
      },
    ],
    edges: {
      actScene: [{ id: `${storyId}_as`, fromActId: actId, toSceneId: sceneId }],
      sceneBeat: [{ id: `${storyId}_sb`, fromSceneId: sceneId, toBeatId: entryBeatId }],
      beat: [
        { id: `${storyId}_e1`, fromBeatId: entryBeatId, toBeatId: timerBeatId },
        { id: `${storyId}_e2`, fromBeatId: timerBeatId, toBeatId: choiceBeatId },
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
    authoringMeta: {
      liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(),
    },
  };
}

function timerBeatSceneDocument(options: {
  durationMs: number;
  stamp?: boolean;
  withOutgoingEdge?: boolean;
  secondNarrationShowContinue?: boolean;
}): StoryDocument {
  const storyId = "story_tm_beat";
  const actId = `${storyId}_act`;
  const sceneId = `${storyId}_scene`;
  const timerBeatId = `${storyId}_timer`;
  const nextBeatId = `${storyId}_next`;

  const document: StoryDocument = {
    formatVersion: 1,
    id: storyId,
    title: "Timer beat",
    version: "1.0.0",
    entry: { actId, sceneId, beatId: timerBeatId },
    acts: [{ id: actId, title: "Act", order: 1 }],
    scenes: [
      {
        id: sceneId,
        title: "Scene",
        entryBeatId: timerBeatId,
        attachedSetIds: [],
        activeSetId: "",
        attachedCharacterIds: [],
      },
    ],
    beats: [
      {
        id: timerBeatId,
        sceneId,
        kind: "timer",
        title: "Wait",
        body: { durationMs: options.durationMs },
      },
      {
        id: nextBeatId,
        sceneId,
        kind: "narration",
        title: "After timer",
        body: {
          text: "Second narration lands here.",
          ...(options.secondNarrationShowContinue ? { showContinue: true } : {}),
        },
      },
    ],
    edges: {
      actScene: [{ id: `${storyId}_as`, fromActId: actId, toSceneId: sceneId }],
      sceneBeat: [{ id: `${storyId}_sb`, fromSceneId: sceneId, toBeatId: timerBeatId }],
      beat: options.withOutgoingEdge !== false
        ? [{ id: `${storyId}_edge`, fromBeatId: timerBeatId, toBeatId: nextBeatId }]
        : [],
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

  if (options.stamp !== false) {
    return {
      ...document,
      authoringMeta: {
        liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(),
      },
    };
  }
  return document;
}

describe("StoryPlaySession timer beat", () => {
  it("auto-starts the timer on beat.entered and advances after duration", () => {
    const clock = new FakeClock(0);
    const document = timerBeatSceneDocument({ durationMs: 2_000 });
    const nextBeatId = `${document.id}_next`;
    const session = new StoryPlaySession(document, clock);

    expect(session.getViewModel().position.beatId).toBe(`${document.id}_timer`);

    clock.advance(2_000);
    session.tick();

    expect(session.getViewModel().position.beatId).toBe(nextBeatId);
    expect(session.getViewModel().narrationText).toContain("Second narration lands here.");
  });

  it("allows zero duration and advances immediately", () => {
    const clock = new FakeClock(0);
    const document = timerBeatSceneDocument({ durationMs: 0 });
    const nextBeatId = `${document.id}_next`;
    const session = new StoryPlaySession(document, clock);

    expect(session.getViewModel().position.beatId).toBe(nextBeatId);
  });

  it("dispatches timer.completed with the timer beat id", () => {
    const clock = new FakeClock(0);
    const document = timerBeatSceneDocument({ durationMs: 1_000, withOutgoingEdge: false });
    const timerBeatId = `${document.id}_timer`;
    const session = new StoryPlaySession(document, clock);
    const dispatched: Array<{ event: string; context?: unknown }> = [];
    const original = (
      session as unknown as {
        dispatchEvent: (event: string, context?: unknown) => void;
      }
    ).dispatchEvent.bind(session);
    vi.spyOn(
      session as unknown as {
        dispatchEvent: (event: string, context?: unknown) => void;
      },
      "dispatchEvent",
    ).mockImplementation((event, context) => {
      dispatched.push({ event, context });
      return original(event, context);
    });

    clock.advance(1_000);
    session.tick();

    expect(
      dispatched.some(
        (item) =>
          item.event === "timer.completed" &&
          item.context != null &&
          typeof item.context === "object" &&
          (item.context as { timerBeatId?: string }).timerBeatId === timerBeatId,
      ),
    ).toBe(true);
  });

  it("exposes timerBeatId and decreasing remainingMs on the Timer beat view", () => {
    const clock = new FakeClock(0);
    const document = timerBeatSceneDocument({ durationMs: 5_000 });
    const timerBeatId = `${document.id}_timer`;
    const session = new StoryPlaySession(document, clock);

    const first = session.getViewModel();
    expect(first.timers).toHaveLength(1);
    expect(first.timers[0]?.timerBeatId).toBe(timerBeatId);
    expect(first.timers[0]?.attachmentId).toBeUndefined();
    expect(first.timers[0]?.remainingMs).toBe(5_000);
    expect(first.awaitingContinue).toBe(false);

    clock.advance(2_000);
    session.tick();
    expect(session.getViewModel().timers[0]?.remainingMs).toBe(3_000);
  });

  it("shows no Continue on the Timer beat and exposes countdown after entry Continue", () => {
    const clock = new FakeClock(0);
    const document = entryShowContinueTimerChoiceDocument();
    const timerBeatId = `${document.id}_timer`;
    const session = new StoryPlaySession(document, clock, { presentationAck: "ui" });

    expect(session.getViewModel().awaitingContinue).toBe(true);
    session.continue();

    const onTimer = session.getViewModel();
    expect(onTimer.position.beatId).toBe(timerBeatId);
    expect(onTimer.awaitingContinue).toBe(false);
    expect(onTimer.timers).toHaveLength(1);
    expect(onTimer.timers[0]?.timerBeatId).toBe(timerBeatId);
    expect(onTimer.timers[0]?.remainingMs).toBe(4_000);
  });

  it("dispatches beat.ended after timer completion on a converted story", () => {
    const clock = new FakeClock(0);
    const document = timerBeatSceneDocument({ durationMs: 500 });
    const session = new StoryPlaySession(document, clock);
    const dispatched: string[] = [];
    const original = (
      session as unknown as { dispatchEvent: (event: string, context?: unknown) => void }
    ).dispatchEvent.bind(session);
    vi.spyOn(
      session as unknown as { dispatchEvent: (event: string) => void },
      "dispatchEvent",
    ).mockImplementation((event, context) => {
      dispatched.push(event);
      return original(event, context);
    });

    clock.advance(500);
    session.tick();

    expect(dispatched.includes("beat.ended")).toBe(true);
  });
});