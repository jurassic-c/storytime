import {
  createCompleteLiveSetBeatsMigrationStamp,
  emptyStoryLibraries,
  type StoryDocument,
} from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { FakeClock } from "./clock.js";
import { createReferenceCrossSceneChoiceDocument } from "./fixtures/reference-cross-scene-document.js";
import { StoryPlaySession } from "./story-play-session.js";

function stampedEntryDoc(body: { text: string; showContinue?: boolean }): StoryDocument {
  const actId = "act";
  const sceneId = "scene";
  const beatId = "entry";
  return {
    formatVersion: 1,
    id: "story_ls",
    title: "Live set",
    version: "1.0.0",
    entry: { actId, sceneId, beatId },
    acts: [{ id: actId, name: "Act I", order: 1 }],
    scenes: [{ id: sceneId, name: "Scene entry", entryBeatId: beatId }],
    beats: [
      {
        id: beatId,
        sceneId,
        kind: "narration",
        title: "Entry beat",
        body,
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

describe("StoryPlaySession converted narration pacing", () => {
  it("hard-stops empty stamped narration after presentation ack", () => {
    const document = stampedEntryDoc({ text: "" });
    const session = new StoryPlaySession(document, undefined, {
      presentationAck: "ui",
    });
    let view = session.getViewModel();
    expect(view.phase).toBe("running");
    expect(view.narrationText).toBeNull();

    session.acknowledgeBeatPresented();
    view = session.getViewModel();
    expect(view.phase).toBe("error");
    expect(view.errorMessage).toMatch(/no outgoing path/i);
  });

  it("shows narration then hard-stops with no_outgoing_beat_edge after presentation", () => {
    const document = stampedEntryDoc({ text: "Held line." });
    const session = new StoryPlaySession(document, undefined, {
      presentationAck: "ui",
    });
    let view = session.getViewModel();
    expect(view.phase).toBe("running");
    expect(view.narrationText).toBe("Held line.");

    session.acknowledgeBeatPresented();
    view = session.getViewModel();
    expect(view.phase).toBe("error");
    expect(view.errorMessage).toMatch(/no outgoing path/i);
  });

  it("defers finish when showContinue is true until Continue", () => {
    const document = stampedEntryDoc({
      text: "Wait for continue.",
      showContinue: true,
    });
    const session = new StoryPlaySession(document);
    const view = session.getViewModel();
    expect(view.phase).toBe("running");
    expect(view.awaitingContinue).toBe(true);

    session.continue();
    const after = session.getViewModel();
    expect(after.phase).toBe("error");
    expect(after.errorMessage).toMatch(/no outgoing path/i);
  });

  it("keeps legacy terminal pacing on unstamped reaction-free documents", () => {
    const document = stampedEntryDoc({ text: "Classic." });
    delete document.authoringMeta;
    const session = new StoryPlaySession(document);
    expect(session.getViewModel().phase).toBe("terminal");
  });

  it("restart() on legacy ui presentation returns to entry narration before terminal", () => {
    const document = stampedEntryDoc({ text: "The bridge is watched tonight." });
    delete document.authoringMeta;
    const session = new StoryPlaySession(document, undefined, {
      presentationAck: "ui",
    });
    expect(session.getViewModel().phase).toBe("terminal");

    session.restart();
    const after = session.getViewModel();
    expect(after.phase).toBe("running");
    expect(after.narrationText).toMatch(/bridge is watched tonight/i);
    expect(after.position).toEqual(document.entry);
  });

  it("restart() on legacy multi-beat play can reach terminal again after traversal", () => {
    const clock = new FakeClock(0);
    const document = createReferenceCrossSceneChoiceDocument("legacy_restart_terminal", {
      durationMs: 50,
    });
    const session = new StoryPlaySession(document, clock, { presentationAck: "ui" });

    clock.advance(50);
    session.tick();
    const edgeA = document.edges.beat.find((edge) => edge.label === "A");
    expect(edgeA?.id).toBeTruthy();
    session.selectPath(edgeA!.id);
    expect(session.getViewModel().phase).toBe("terminal");

    session.restart();
    expect(session.getViewModel().phase).toBe("running");
    expect(session.getViewModel().position).toEqual(document.entry);

    clock.advance(50);
    session.tick();
    session.selectPath(edgeA!.id);
    expect(session.getViewModel().phase).toBe("terminal");
  });

  it("restart() on legacy_pacing classified document returns to running entry (T-49)", () => {
    const document = stampedEntryDoc({ text: "The bridge is watched tonight." });
    document.authoringMeta = {
      liveSetBeatsMigration: {
        convertedAt: "2026-01-01T00:00:00.000Z",
        status: "legacy_pacing",
        summary: {
          moveBeatsCreated: 0,
          timerBeatsCreated: 0,
          liveSetsCreated: 0,
          reactionsMapped: 0,
          skipped: 0,
        },
        leftovers: [],
      },
    };
    const session = new StoryPlaySession(document, undefined, {
      presentationAck: "ui",
    });
    expect(session.getViewModel().phase).toBe("terminal");

    session.restart();
    expect(session.getViewModel().phase).toBe("running");
  });
});