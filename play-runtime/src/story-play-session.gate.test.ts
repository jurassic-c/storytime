import { describe, expect, it } from "vitest";

import { FakeClock } from "./clock.js";
import { resolveAttributePath } from "./attribute-path-resolver.js";
import { createGatedChoiceDocument } from "./fixtures/gated-choice-document.js";
import { PlaytestError } from "./playtest-error.js";
import { StoryPlaySession } from "./story-play-session.js";

function landOnChoiceBeat(session: StoryPlaySession, clock: FakeClock, durationMs: number): void {
  clock.advance(durationMs);
  session.tick();
}

describe("StoryPlaySession gates and effects", () => {
  it("hides gated paths that do not pass (only passing options are offered)", () => {
    const clock = new FakeClock(0);
    const document = createGatedChoiceDocument("gated_ui");
    const session = new StoryPlaySession(document, clock);
    landOnChoiceBeat(session, clock, 100);

    const choices = session.getViewModel().choices;
    expect(choices).toHaveLength(1);
    expect(choices[0]?.label).toBe("A");
    expect(choices.find((item) => item.label === "B")).toBeUndefined();
  });

  it("applies path effects before beat entry", () => {
    const clock = new FakeClock(0);
    const document = createGatedChoiceDocument("path_fx");
    const session = new StoryPlaySession(document, clock);
    landOnChoiceBeat(session, clock, 100);

    session.selectPath(`${document.id}_edge_a`);
    expect(session.getLiveState().flags.get("took_alley")).toBe(true);
  });

  it("applies onEnter effects when entering a beat", () => {
    const clock = new FakeClock(0);
    const document = createGatedChoiceDocument("on_enter");
    const session = new StoryPlaySession(document, clock);
    landOnChoiceBeat(session, clock, 100);

    session.selectPath(`${document.id}_edge_a`);
    expect(
      resolveAttributePath(
        session.getLiveState().attributes,
        `scenes.${document.id}_scene_2.visit_count`,
      ),
    ).toBe(1);
  });

  it("does not move when enterGates fail on followEdge navigation", () => {
    const clock = new FakeClock(0);
    const document = createGatedChoiceDocument("enter_block");
    const beatChoiceId = `${document.id}_beat_choice`;
    const lockedTargetId = `${document.id}_beat_locked`;

    document.edges.beat = document.edges.beat.map((edge) =>
      edge.id === `${document.id}_edge_a`
        ? { ...edge, toBeatId: lockedTargetId }
        : edge,
    );
    const lockedBeat = document.beats.find((beat) => beat.id === lockedTargetId);
    if (lockedBeat) {
      lockedBeat.enterGates = [
        { op: "eq", source: "flag", key: "vip_access", value: true },
      ];
    }

    const session = new StoryPlaySession(document, clock);
    landOnChoiceBeat(session, clock, 100);
    expect(session.getViewModel().position.beatId).toBe(beatChoiceId);

    expect(() => session.selectPath(`${document.id}_edge_a`)).toThrow(PlaytestError);
    expect(session.getViewModel().position.beatId).toBe(beatChoiceId);
  });

  it("records fatal error when enterGates fail so UI can read error phase after catch", () => {
    const clock = new FakeClock(0);
    const document = createGatedChoiceDocument("enter_block_ui");
    const beatChoiceId = `${document.id}_beat_choice`;
    const lockedTargetId = `${document.id}_beat_locked`;

    document.edges.beat = document.edges.beat.map((edge) =>
      edge.id === `${document.id}_edge_a`
        ? { ...edge, toBeatId: lockedTargetId }
        : edge,
    );
    const lockedBeat = document.beats.find((beat) => beat.id === lockedTargetId);
    if (lockedBeat) {
      lockedBeat.enterGates = [
        { op: "eq", source: "flag", key: "vip_access", value: true },
      ];
    }

    const session = new StoryPlaySession(document, clock);
    landOnChoiceBeat(session, clock, 100);

    try {
      session.selectPath(`${document.id}_edge_a`);
    } catch (error) {
      expect(error).toBeInstanceOf(PlaytestError);
    }

    const viewModel = session.getViewModel();
    expect(viewModel.phase).toBe("error");
    expect(viewModel.errorMessage).toBe("Beat entry blocked by enterGates");
    expect(viewModel.position.beatId).toBe(beatChoiceId);
  });

  it("ignores selectPath on disabled gated options", () => {
    const clock = new FakeClock(0);
    const document = createGatedChoiceDocument("disabled_click");
    const beatChoiceId = `${document.id}_beat_choice`;
    const session = new StoryPlaySession(document, clock);
    landOnChoiceBeat(session, clock, 100);

    session.selectPath(`${document.id}_edge_b`);
    expect(session.getViewModel().position.beatId).toBe(beatChoiceId);
  });
});