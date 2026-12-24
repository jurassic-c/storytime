import { describe, expect, it } from "vitest";

import { createConvertedDialogDocument } from "./fixtures/converted-dialog-document.js";
import { PLAYTEST_EMPTY_DIALOG_BEAT_MESSAGE } from "./playtest-error.js";
import { StoryPlaySession } from "./story-play-session.js";

describe("StoryPlaySession dialog lines", () => {
  it("shows each line with Continue before advancing to the next line", () => {
    const document = createConvertedDialogDocument();
    const session = new StoryPlaySession(document);
    let view = session.getViewModel();

    expect(view.beatKind).toBe("dialog");
    expect(view.dialogCurrentLine?.text).toBe("First line.");
    expect(view.dialogCurrentLine?.speakerLabel).toBe("Narrator");
    expect(view.dialogTranscript).toEqual([]);
    expect(view.awaitingContinue).toBe(true);

    session.continue();
    view = session.getViewModel();
    expect(view.dialogTranscript).toEqual([
      { speakerLabel: "Narrator", text: "First line." },
    ]);
    expect(view.dialogCurrentLine?.text).toBe("Second line.");
    expect(view.awaitingContinue).toBe(true);
    expect(view.position.beatId).toBe("dlg");
  });

  it("traverses the plain exit after the last line Continue", () => {
    const document = createConvertedDialogDocument();
    const session = new StoryPlaySession(document);

    session.continue();
    session.continue();

    const view = session.getViewModel();
    expect(view.position.beatId).toBe("after");
    expect(view.narrationText).toBe("After.");
    expect(view.dialogCurrentLine).toBeNull();
  });

  it("hard-stops on an empty dialog beat at entry", () => {
    const document = createConvertedDialogDocument({ nodes: { nodes: [] } });
    expect(() => new StoryPlaySession(document)).toThrow(PLAYTEST_EMPTY_DIALOG_BEAT_MESSAGE);
  });

  it("resolves a named speaker from the story cast", () => {
    const document = createConvertedDialogDocument({
      nodes: {
        nodes: [{ kind: "line", id: "l1", text: "Hello from Alice.", speakerId: "alice" }],
      },
      characters: [{ id: "alice", name: "Alice" }],
    });
    const session = new StoryPlaySession(document);

    expect(session.getViewModel().dialogCurrentLine?.speakerLabel).toBe("Alice");
  });

  it("hard-stops when a dialog line references an unknown speaker", () => {
    const document = createConvertedDialogDocument({
      nodes: {
        nodes: [{ kind: "line", id: "l1", text: "Who am I?", speakerId: "missing" }],
      },
    });

    expect(() => new StoryPlaySession(document)).toThrow(
      expect.objectContaining({
        name: "PlaytestError",
        code: "dialog_unknown_speaker",
      }),
    );
  });

  it("hard-stops when a dialog line has no text", () => {
    const document = createConvertedDialogDocument({
      nodes: {
        nodes: [{ kind: "line", id: "l1", text: "   " }],
      },
    });

    expect(() => new StoryPlaySession(document)).toThrow(
      expect.objectContaining({
        name: "PlaytestError",
        code: "empty_dialog_line",
      }),
    );
  });
});