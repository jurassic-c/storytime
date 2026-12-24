import userEvent from "@testing-library/user-event";

/** Instant keystrokes: tests assert resulting values, not typing cadence. */
export function setupUser() {
  return userEvent.setup({ delay: null });
}
