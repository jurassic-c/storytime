import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ValidationSummary } from "./validation-summary.js";

describe("validation-summary", () => {
  it("lists warning messages from the validation API", () => {
    render(
      <ValidationSummary
        warnings={[
          {
            code: "ORPHAN_TIMER_COMPLETION",
            message: "Timer has no completion reaction on this beat.",
          },
        ]}
        errors={[]}
      />,
    );

    expect(
      screen.getByText(/timer has no completion reaction on this beat/i),
    ).toBeInTheDocument();
  });

  it("shows validation error count and messages when errors are present", () => {
    render(
      <ValidationSummary
        warnings={[]}
        errors={[
          {
            code: "MISSING_PATH_TARGET",
            message: "Choice option A has no Goes to target.",
          },
        ]}
      />,
    );

    expect(screen.getByText(/1 validation error/i)).toBeInTheDocument();
    expect(screen.getByText(/no goes to target/i)).toBeInTheDocument();
  });
});