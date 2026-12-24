import { describe, expect, it } from "vitest";

import { FakeClock } from "./clock.js";
import { createReferenceCrossSceneChoiceDocument } from "./fixtures/reference-cross-scene-document.js";
import { createReferenceTimerToChoiceDocument } from "./fixtures/reference-timer-choice-document.js";
import { StoryPlaySession } from "./story-play-session.js";

function landOnChoiceBeat(session: StoryPlaySession, clock: FakeClock, durationMs: number): void {
  clock.advance(durationMs);
  session.tick();
}

describe("StoryPlaySession revealContinue", () => {
  it("blocks followEdge until continue() is called", () => {
    const clock = new FakeClock(0);
    const document = createReferenceCrossSceneChoiceDocument("reveal_cont", {
      durationMs: 200,
      includeRevealContinue: true,
    });
    const choiceBeatId = `${document.id}_beat_choice`;
    const session = new StoryPlaySession(document, clock);

    landOnChoiceBeat(session, clock, 200);

    expect(session.getViewModel().awaitingContinue).toBe(true);
    expect(session.getViewModel().position.beatId).toBe(document.entry.beatId);
    expect(session.getViewModel().choices).toEqual([]);

    session.continue();

    expect(session.getViewModel().awaitingContinue).toBe(false);
    expect(session.getViewModel().position.beatId).toBe(choiceBeatId);
  });
});

describe("StoryPlaySession choice selection", () => {
  it("exposes choice labels when waiting on a choice beat", () => {
    const clock = new FakeClock(0);
    const document = createReferenceCrossSceneChoiceDocument("choices", { durationMs: 100 });
    const session = new StoryPlaySession(document, clock);
    landOnChoiceBeat(session, clock, 100);

    const viewModel = session.getViewModel();
    expect(viewModel.choices.map((item) => item.label)).toEqual(["A", "B"]);
    expect(viewModel.choices.every((item) => !item.disabled)).toBe(true);
  });

  it("selectPath moves cross-scene when only the entry scene has an actScene edge", () => {
    const clock = new FakeClock(0);
    const document = createReferenceCrossSceneChoiceDocument("single_act_edge", {
      durationMs: 100,
    });
    document.edges.actScene = document.edges.actScene.filter((edge) =>
      edge.toSceneId.includes("scene_1"),
    );

    const session = new StoryPlaySession(document, clock);
    landOnChoiceBeat(session, clock, 100);
    session.selectPath(`${document.id}_edge_a`);

    expect(session.getViewModel().contextTitles.sceneTitle).toBe("Scene 2");
  });

  it("selectPath moves to Scene 2 or Scene 3 entry beats", () => {
    const clock = new FakeClock(0);
    const document = createReferenceCrossSceneChoiceDocument("branch", { durationMs: 100 });
    const edgeAId = `${document.id}_edge_a`;
    const edgeBId = `${document.id}_edge_b`;
    const session = new StoryPlaySession(document, clock);
    landOnChoiceBeat(session, clock, 100);

    session.selectPath(edgeAId);
    let viewModel = session.getViewModel();
    expect(viewModel.contextTitles.sceneTitle).toBe("Scene 2");
    expect(viewModel.contextTitles.beatTitle).toBe("Scene 2 entry");
    expect(viewModel.narrationText).toBe("You took the alley.");

    const sessionB = new StoryPlaySession(document, clock);
    landOnChoiceBeat(sessionB, clock, 100);
    sessionB.selectPath(edgeBId);
    viewModel = sessionB.getViewModel();
    expect(viewModel.contextTitles.sceneTitle).toBe("Scene 3");
    expect(viewModel.narrationText).toBe("You followed the harbor road.");
  });

  it("does not auto-advance when only one choice option is available", () => {
    const clock = new FakeClock(0);
    const document = createReferenceTimerToChoiceDocument("single", { durationMs: 50 });
    const choiceBeatId = `${document.id}_beat_choice`;
    const edgeId = `${document.id}_edge_single`;
    document.edges.beat.push({
      id: edgeId,
      fromBeatId: choiceBeatId,
      toBeatId: `${document.id}_beat_solo_target`,
      kind: "choice",
      label: "A",
    });
    document.beats.push({
      id: `${document.id}_beat_solo_target`,
      sceneId: document.entry.sceneId,
      kind: "narration",
      title: "Solo target",
      body: { text: "Only path." },
    });

    const session = new StoryPlaySession(document, clock);
    landOnChoiceBeat(session, clock, 50);

    expect(session.getViewModel().position.beatId).toBe(choiceBeatId);
    expect(session.getViewModel().choices).toHaveLength(1);

    session.selectPath(edgeId);
    expect(session.getViewModel().position.beatId).toBe(`${document.id}_beat_solo_target`);
  });
});