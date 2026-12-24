import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { StageCastPanel } from "./stage-cast-panel";

describe("StageCastPanel", () => {
  it("lists on-stage characters with optional location names", () => {
    render(
      <StageCastPanel
        activeSetName="Diner lobby"
        members={[
          {
            characterId: "alice",
            characterName: "Alice",
            locationId: "counter_stool",
            locationName: "Counter stool",
          },
          { characterId: "bob", characterName: "Bob" },
        ]}
      />,
    );

    expect(screen.getByLabelText("On stage")).toBeInTheDocument();
    expect(screen.getByText(/Diner lobby/)).toBeInTheDocument();
    expect(screen.getByText(/Alice/)).toBeInTheDocument();
    expect(screen.getByText(/Counter stool/)).toBeInTheDocument();
    expect(screen.getByText(/On stage without a specific location/)).toBeInTheDocument();
  });

  it("shows empty roster copy when nobody is present", () => {
    render(<StageCastPanel activeSetName="Stage" members={[]} />);

    expect(
      screen.getByText(/no characters are present on this set at play start/i),
    ).toBeInTheDocument();
  });
});