type RunningTimer = {
  attachmentId: string;
  startedAtMs: number;
  durationMs: number;
};

export type TimerSchedulerCallbacks = {
  onTimerCompleted: (attachmentId: string) => void;
};

export class TimerScheduler {
  private readonly running = new Map<string, RunningTimer>();
  private readonly callbacks: TimerSchedulerCallbacks;

  constructor(callbacks: TimerSchedulerCallbacks) {
    this.callbacks = callbacks;
  }

  /** @returns false when the timer was already running (no-op). */
  start(attachmentId: string, durationMs: number, nowMs: number): boolean {
    if (this.running.has(attachmentId)) {
      return false;
    }
    if (durationMs <= 0) {
      this.callbacks.onTimerCompleted(attachmentId);
      return true;
    }
    this.running.set(attachmentId, { attachmentId, startedAtMs: nowMs, durationMs });
    return true;
  }

  tick(nowMs: number): void {
    for (const [attachmentId, timer] of [...this.running.entries()]) {
      const elapsed = nowMs - timer.startedAtMs;
      if (elapsed >= timer.durationMs) {
        this.running.delete(attachmentId);
        this.callbacks.onTimerCompleted(attachmentId);
      }
    }
  }

  isRunning(attachmentId: string): boolean {
    return this.running.has(attachmentId);
  }

  getRemainingMs(attachmentId: string, nowMs: number): number | null {
    const timer = this.running.get(attachmentId);
    if (!timer) {
      return null;
    }
    return Math.max(0, timer.durationMs - (nowMs - timer.startedAtMs));
  }

  listRunning(): string[] {
    return [...this.running.keys()];
  }

  cancel(timerId: string): void {
    this.running.delete(timerId);
  }

  reset(): void {
    this.running.clear();
  }
}