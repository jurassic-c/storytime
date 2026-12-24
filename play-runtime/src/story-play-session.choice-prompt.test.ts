import { describe, expect, it } from "vitest";

import { FakeClock } from "./clock.js";
import { createReferenceTimerToChoiceDocument } from "./fixtures/reference-timer-choice-document.js";
import { StoryPlaySession } from "./story-play-session.js";

describe("StoryPlaySession choice prompt", () => {
  it("exposes choice body text in narrationText on choice beats", () => {
    const clock = new FakeClock(0);
    const document = createReferenceTimerToChoiceDocument("prompt", { durationMs: 50 });
    const choiceBeat = document.beats.find((beat) => beat.kind === "choice");
    if (choiceBeat) {
      choiceBeat.body = { text: "Pick your route." };
    }

    const session = new StoryPlaySession(document, clock);
    clock.advance(50);
    session.tick();

    expect(session.getViewModel().narrationText).toBe("Pick your route.");
    expect(session.getViewModel().beatKind).toBe("choice");
  });
});