import { describe, expect, it } from "vitest";

import { FakeClock } from "./clock.js";
import { createReferenceTimerToChoiceDocument } from "./fixtures/reference-timer-choice-document.js";
import { StoryPlaySession } from "./story-play-session.js";

describe("StoryPlaySession timer path", () => {
  it("keeps the timer idle until beat.entered starts it", () => {
    const clock = new FakeClock(0);
    const document = createReferenceTimerToChoiceDocument("t_idle", { durationMs: 10_000 });
    const session = new StoryPlaySession(document, clock);

    expect(session.getViewModel().timers).toHaveLength(1);
    expect(session.getViewModel().timers[0]?.remainingMs).toBe(10_000);
    expect(session.getViewModel().position.beatId).toBe(document.entry.beatId);
  });

  it("reaches choice beat when document id differs from entity id root (E2E stories)", () => {
    const storyId = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
    const entityIdRoot = `story_${storyId.replace(/-/g, "_")}`;
    const document = {
      ...createReferenceTimerToChoiceDocument(entityIdRoot, { durationMs: 300 }),
      id: storyId,
    };
    const choiceBeatId = `${entityIdRoot}_beat_choice`;
    const clock = new FakeClock(0);
    const session = new StoryPlaySession(document, clock);
    clock.advance(300);
    session.tick();
    expect(session.getViewModel().position.beatId).toBe(choiceBeatId);
  });

  it("dispatches timer.completed and followEdge to the choice beat", () => {
    const clock = new FakeClock(0);
    const document = createReferenceTimerToChoiceDocument("t_path", { durationMs: 3_000 });
    const choiceBeatId = `${document.id}_beat_choice`;
    const session = new StoryPlaySession(document, clock);

    clock.advance(3_000);
    session.tick();

    const viewModel = session.getViewModel();
    expect(viewModel.timers).toEqual([]);
    expect(viewModel.position.beatId).toBe(choiceBeatId);
    expect(viewModel.contextTitles.beatTitle).toBe("Choice beat");
  });

  it("starts the timer on scene.start when wired", () => {
    const clock = new FakeClock(0);
    const document = createReferenceTimerToChoiceDocument("t_scene", {
      durationMs: 8_000,
      startOnSceneStart: true,
    });
    const session = new StoryPlaySession(document, clock);

    expect(session.getViewModel().timers).toHaveLength(1);
    expect(session.getViewModel().timers[0]?.remainingMs).toBe(8_000);
  });

  it("schedules two timers on the same beat independently", () => {
    const clock = new FakeClock(0);
    const document = createReferenceTimerToChoiceDocument("t_multi", {
      durationMs: 10_000,
      secondTimerDurationMs: 4_000,
    });
    const session = new StoryPlaySession(document, clock);

    expect(session.getViewModel().timers).toHaveLength(2);

    clock.advance(4_000);
    session.tick();
    expect(session.getViewModel().timers).toHaveLength(1);
    expect(session.getViewModel().timers[0]?.remainingMs).toBe(6_000);

    clock.advance(6_000);
    session.tick();
    expect(session.getViewModel().position.beatId).toBe(`${document.id}_beat_choice`);
  });

  it("lands immediately on the choice beat when durationMs is zero", () => {
    const clock = new FakeClock(0);
    const document = createReferenceTimerToChoiceDocument("t_zero", { durationMs: 0 });
    const session = new StoryPlaySession(document, clock);

    expect(session.getViewModel().position.beatId).toBe(`${document.id}_beat_choice`);
  });
});