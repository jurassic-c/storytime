import { describe, expect, it, vi } from "vitest";

import { createReferenceTimerToChoiceDocument } from "./fixtures/reference-timer-choice-document.js";
import { runReactionsForEvent } from "./reaction-runner.js";
import { TimerScheduler } from "./timer-scheduler.js";

describe("runReactionsForEvent", () => {
  it("ignores a second startTimer while the attachment timer is running", () => {
    const document = createReferenceTimerToChoiceDocument("rx_noop", { durationMs: 5_000 });
    const beatId = document.entry.beatId;
    const onComplete = vi.fn();
    const scheduler = new TimerScheduler({ onTimerCompleted: onComplete });
    let currentBeatId = beatId;

    const startTwice = () => {
      runReactionsForEvent(
        {
          document,
          getCurrentBeatId: () => currentBeatId,
          followBeatEdge: () => {},
          dispatchEvent: () => {},
          timerScheduler: scheduler,
          nowMs: () => 0,
          onAwaitingContinue: () => {},
          executeEnterSet: () => {},
          executeLeaveSet: () => {},
          executeMoveCharacterToLocation: () => {},
        },
        "beat.entered",
      );
      runReactionsForEvent(
        {
          document,
          getCurrentBeatId: () => currentBeatId,
          followBeatEdge: () => {},
          dispatchEvent: () => {},
          timerScheduler: scheduler,
          nowMs: () => 0,
          onAwaitingContinue: () => {},
          executeEnterSet: () => {},
          executeLeaveSet: () => {},
          executeMoveCharacterToLocation: () => {},
        },
        "beat.entered",
      );
    };

    startTwice();
    expect(scheduler.listRunning()).toHaveLength(1);
    scheduler.tick(5_000);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});