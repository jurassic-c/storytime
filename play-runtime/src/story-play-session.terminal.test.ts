import { describe, expect, it } from "vitest";

import { FakeClock } from "./clock.js";
import { createReferenceCrossSceneChoiceDocument } from "./fixtures/reference-cross-scene-document.js";
import { createReferenceEntryDocument } from "./fixtures/reference-entry-document.js";
import { resolveAttributePath } from "./attribute-path-resolver.js";
import { createGatedChoiceDocument } from "./fixtures/gated-choice-document.js";
import { StoryPlaySession } from "./story-play-session.js";

describe("StoryPlaySession terminal", () => {
  it("marks a dead-end narration beat as terminal after entry", () => {
    const document = createReferenceEntryDocument("dead_end_entry");
    const session = new StoryPlaySession(document);
    const viewModel = session.getViewModel();

    expect(viewModel.phase).toBe("terminal");
    expect(viewModel.position).toEqual(document.entry);
  });

  it("is not terminal on a choice beat waiting for selection", () => {
    const clock = new FakeClock(0);
    const document = createReferenceCrossSceneChoiceDocument("choice_wait", {
      durationMs: 100,
    });
    const session = new StoryPlaySession(document, clock);
    clock.advance(100);
    session.tick();

    expect(session.getViewModel().phase).toBe("running");
    expect(session.getViewModel().choices).toHaveLength(2);
  });

  it("is terminal after following a path to a narration dead-end", () => {
    const clock = new FakeClock(0);
    const document = createReferenceCrossSceneChoiceDocument("dead_end_branch", {
      durationMs: 50,
    });
    const session = new StoryPlaySession(document, clock);
    clock.advance(50);
    session.tick();

    const edgeA = document.edges.beat.find((edge) => edge.label === "A");
    expect(edgeA?.id).toBeTruthy();
    session.selectPath(edgeA!.id);

    const viewModel = session.getViewModel();
    expect(viewModel.phase).toBe("terminal");
    expect(viewModel.narrationText).toMatch(/alley/i);
  });

  it("restart() resets position, live state, and returns to entry with a running timer", () => {
    const clock = new FakeClock(0);
    const document = createGatedChoiceDocument("restart_live");
    const session = new StoryPlaySession(document, clock);
    clock.advance(100);
    session.tick();

    session.selectPath(`${document.id}_edge_a`);
    expect(session.getLiveState().flags.get("took_alley")).toBe(true);
    expect(
      resolveAttributePath(
        session.getLiveState().attributes,
        `scenes.${document.id}_scene_2.visit_count`,
      ),
    ).toBe(1);
    expect(session.getViewModel().phase).toBe("terminal");

    session.restart();

    const after = session.getViewModel();
    expect(after.position).toEqual(document.entry);
    expect(after.phase).toBe("running");
    expect(session.getLiveState().flags.get("took_alley")).toBeUndefined();
    expect(session.getLiveState().flags.get("harbor_open")).toBe(false);
    expect(after.timers.length).toBeGreaterThan(0);
  });
});