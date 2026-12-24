import { type StoryDocument } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { createConvertedDialogDocument } from "./fixtures/converted-dialog-document.js";
import { createReferenceEntryDocument } from "./fixtures/reference-entry-document.js";
import { createGatedChoiceDocument } from "./fixtures/gated-choice-document.js";
import { FakeClock } from "./clock.js";

import {
  PLAYTEST_EMPTY_DIALOG_BEAT_MESSAGE,
  PLAYTEST_NO_AVAILABLE_CHOICE_OPTION_MESSAGE,
  PLAYTEST_UNSUPPORTED_BEAT_MESSAGE,
  PlaytestError,
  playtestStoppedMessage,
} from "./playtest-error.js";
import { StoryPlaySession } from "./story-play-session.js";

function landOnChoiceBeat(session: StoryPlaySession, clock: FakeClock, durationMs: number): void {
  clock.advance(durationMs);
  session.tick();
}

describe("playtest errors", () => {
  it("hard-stops on unsupported beat kinds with exact UX copy", () => {
    const base = createReferenceEntryDocument();
    const document: StoryDocument = {
      ...base,
      beats: base.beats.map((beat) =>
        beat.id === base.entry.beatId
          ? { ...beat, kind: "__unsupported_test_kind__" }
          : beat,
      ),
    };

    expect(() => new StoryPlaySession(document)).toThrow(PlaytestError);
    try {
      new StoryPlaySession(document);
    } catch (error) {
      expect(error).toBeInstanceOf(PlaytestError);
      expect((error as PlaytestError).message).toBe(PLAYTEST_UNSUPPORTED_BEAT_MESSAGE);
      expect((error as PlaytestError).code).toBe("unsupported_beat_kind");
    }
  });

  it("hard-stops when followEdge targets a missing beat", () => {
    const document = createReferenceEntryDocument();
    const beat = document.beats.find((item) => item.id === document.entry.beatId);
    if (!beat) {
      throw new Error("fixture missing entry beat");
    }
    beat.reactions = [
      {
        on: "beat.entered",
        do: [{ op: "followEdge", edgeId: "missing_edge" }],
      },
    ];
    document.edges.beat = [
      {
        id: "missing_edge",
        fromBeatId: document.entry.beatId,
        toBeatId: "ghost_beat",
      },
    ];

    expect(() => new StoryPlaySession(document)).toThrow(PlaytestError);
    try {
      new StoryPlaySession(document);
    } catch (error) {
      expect((error as PlaytestError).message).toBe(
        playtestStoppedMessage(
          "a reaction tries to Go to a beat that doesn't exist in your saved story.",
        ),
      );
    }
  });

  it("supports a converted dialog beat that has conversation lines", () => {
    const document = createConvertedDialogDocument({
      nodes: {
        nodes: [{ kind: "line", id: "l1", text: "Hello." }],
      },
    });

    const session = new StoryPlaySession(document);
    expect(session.getViewModel().beatKind).toBe("dialog");
    expect(session.getViewModel().dialogCurrentLine?.text).toBe("Hello.");
  });

  it("hard-stops when a dialog beat has no conversation lines at entry", () => {
    const document = createConvertedDialogDocument({
      nodes: { nodes: [] },
      exitToBeatId: "after",
    });
    document.edges.beat = [];

    expect(() => new StoryPlaySession(document)).toThrow(PlaytestError);
    try {
      new StoryPlaySession(document);
    } catch (error) {
      expect((error as PlaytestError).message).toBe(PLAYTEST_EMPTY_DIALOG_BEAT_MESSAGE);
      expect((error as PlaytestError).code).toBe("empty_dialog_beat");
    }
  });

  it("hard-stops when a choice beat has zero available paths", () => {
    const clock = new FakeClock(0);
    const document = createGatedChoiceDocument("all_gated");
    document.edges.beat = document.edges.beat.map((edge) => ({
      ...edge,
      gates: [{ op: "eq", source: "flag", key: "impossible", value: true }],
    }));
    document.libraries = {
      ...document.libraries,
      flags: [{ key: "impossible", initial: false }],
    };

    const session = new StoryPlaySession(document, clock);
    landOnChoiceBeat(session, clock, 100);

    const viewModel = session.getViewModel();
    expect(viewModel.phase).toBe("error");
    expect(viewModel.errorMessage).toBe(PLAYTEST_NO_AVAILABLE_CHOICE_OPTION_MESSAGE);
  });
});