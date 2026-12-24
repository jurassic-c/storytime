import { formatTimerRemaining } from "./format-timer-remaining";

export type TimerCountdownRowProps = {
  remainingMs: number;
};

export function TimerCountdownRow({ remainingMs }: TimerCountdownRowProps) {
  const label = formatTimerRemaining(remainingMs);

  return (
    <div
      className="flex flex-wrap items-baseline gap-x-2 gap-y-1 rounded-md border border-border bg-muted/40 px-3 py-2 text-sm"
      role="status"
      aria-live="polite"
    >
      <span className="font-medium text-foreground">Timer</span>
      <span className="font-mono text-base tabular-nums text-foreground">{label}</span>
      <span className="text-muted-foreground">remaining</span>
    </div>
  );
}