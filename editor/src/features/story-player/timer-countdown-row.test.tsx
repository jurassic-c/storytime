import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { formatTimerRemaining } from "./format-timer-remaining";
import { TimerCountdownRow } from "./timer-countdown-row";

describe("formatTimerRemaining", () => {
  it("formats seconds as M:SS remaining display", () => {
    expect(formatTimerRemaining(42_000)).toBe("0:42");
    expect(formatTimerRemaining(90_000)).toBe("1:30");
  });
});

describe("TimerCountdownRow", () => {
  it("exposes polite live region for countdown text", () => {
    render(<TimerCountdownRow remainingMs={42_000} />);

    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveTextContent("0:42");
    expect(status).toHaveTextContent(/remaining/i);
  });
});