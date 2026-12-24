import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  ValidationDrawer,
  type ValidationIssueView,
} from "./validation-drawer.js";
import { setupUser } from "@/test/setup-user";

const sampleErrors: ValidationIssueView[] = [
  {
    code: "MISSING_PATH_TARGET",
    message: 'Choice option C has no Goes to target.',
    beatId: "beat-choice",
    edgeId: "edge-c",
  },
];

const sampleWarnings: ValidationIssueView[] = [
  {
    code: "ORPHAN_TIMER_COMPLETION",
    message: "Timer has no completion reaction on this beat.",
    beatId: "beat-narration",
  },
];

describe("validation-drawer", () => {
  it("renders error and warning counts with footer copy when expanded", () => {
    render(
      <ValidationDrawer
        errors={sampleErrors}
        warnings={sampleWarnings}
        onIssueActivate={vi.fn()}
      />,
    );

    expect(screen.getByRole("region", { name: /validation/i })).toBeInTheDocument();
    expect(screen.getByText(/1 error/i)).toBeInTheDocument();
    expect(screen.getByText(/1 warning/i)).toBeInTheDocument();
    expect(
      screen.getByText(/you can still save work in progress/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /collapse/i })).toBeInTheDocument();
  });

  it("calls onIssueActivate when a validation row is activated", async () => {
    const onIssueActivate = vi.fn();
    const user = setupUser();

    render(
      <ValidationDrawer
        errors={sampleErrors}
        warnings={[]}
        onIssueActivate={onIssueActivate}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: /choice option c has no goes to target/i }),
    );

    expect(onIssueActivate).toHaveBeenCalledWith(
      expect.objectContaining({
        code: "MISSING_PATH_TARGET",
        beatId: "beat-choice",
        edgeId: "edge-c",
      }),
    );
  });

  it("returns null when there are no issues", () => {
    const { container } = render(
      <ValidationDrawer errors={[]} warnings={[]} onIssueActivate={vi.fn()} />,
    );
    expect(container.firstChild).toBeNull();
  });
});