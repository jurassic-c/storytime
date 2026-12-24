import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { LiveSetStageActions } from "./live-set-stage-actions";

describe("LiveSetStageActions", () => {
  it("renders live-set wait copy and per-character stage action selects", () => {
    const onSelectAction = vi.fn();
    render(
      <LiveSetStageActions
        activeSetName="Bar floor"
        characters={[
          {
            characterId: "alice",
            characterName: "Alice",
            statusLabel: "Booth A",
            options: [
              { value: "move:booth_b", label: "Move to Booth B" },
              { value: "leaveSet", label: "Leave set" },
            ],
          },
          {
            characterId: "bob",
            characterName: "Bob",
            statusLabel: "not on this set",
            helperText: "Enter set is available because Bob is not present on this set.",
            options: [{ value: "enterSet", label: "Enter set" }],
          },
        ]}
        onSelectAction={onSelectAction}
      />,
    );

    expect(screen.getByText(/live on stage/i)).toBeVisible();
    expect(screen.getByLabelText(/alice — stage action/i)).toBeVisible();
    expect(screen.getByLabelText(/bob — stage action/i)).toBeVisible();
    expect(screen.getByText(/enter set is available/i)).toBeVisible();
  });
});