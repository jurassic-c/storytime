import { describe, expect, it, vi } from "vitest";

import { TimerScheduler } from "./timer-scheduler.js";

describe("TimerScheduler", () => {
  it("does not run until start is called", () => {
    const onComplete = vi.fn();
    const scheduler = new TimerScheduler({ onTimerCompleted: onComplete });

    scheduler.tick(10_000);

    expect(onComplete).not.toHaveBeenCalled();
    expect(scheduler.listRunning()).toEqual([]);
  });

  it("fires completion when duration elapses", () => {
    const onComplete = vi.fn();
    const scheduler = new TimerScheduler({ onTimerCompleted: onComplete });

    scheduler.start("att_1", 5_000, 1_000);
    scheduler.tick(5_999);
    expect(onComplete).not.toHaveBeenCalled();

    scheduler.tick(6_000);
    expect(onComplete).toHaveBeenCalledWith("att_1");
    expect(scheduler.isRunning("att_1")).toBe(false);
  });

  it("treats a second start while running as a no-op", () => {
    const onComplete = vi.fn();
    const scheduler = new TimerScheduler({ onTimerCompleted: onComplete });

    expect(scheduler.start("att_1", 5_000, 0)).toBe(true);
    expect(scheduler.start("att_1", 2_000, 100)).toBe(false);
    scheduler.tick(5_000);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("completes immediately when durationMs is zero or negative", () => {
    const onComplete = vi.fn();
    const scheduler = new TimerScheduler({ onTimerCompleted: onComplete });

    scheduler.start("att_zero", 0, 100);
    expect(onComplete).toHaveBeenCalledWith("att_zero");
    expect(scheduler.isRunning("att_zero")).toBe(false);
  });

  it("cancels a running timer without firing completion", () => {
    const onComplete = vi.fn();
    const scheduler = new TimerScheduler({ onTimerCompleted: onComplete });

    scheduler.start("beat_tm", 5_000, 0);
    scheduler.cancel("beat_tm");
    scheduler.tick(10_000);
    expect(onComplete).not.toHaveBeenCalled();
    expect(scheduler.isRunning("beat_tm")).toBe(false);
  });
});