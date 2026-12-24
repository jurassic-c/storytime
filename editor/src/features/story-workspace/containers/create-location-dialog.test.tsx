import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { setupUser } from "@/test/setup-user";

import {
  CreateLocationDialog,
  DUPLICATE_LOCATION_ID_MESSAGE,
} from "./create-location-dialog.js";

describe("CreateLocationDialog", () => {
  it("shows duplicate id error for existing location on set", async () => {
    const user = setupUser();
    render(
      <CreateLocationDialog
        open
        storyTitle="Moonlit Crossing"
        setName="Harbor pier"
        setId="harbor_pier"
        existingLocationIds={["pier_rail"]}
        onOpenChange={() => {}}
        onCreate={vi.fn()}
      />,
    );

    await user.type(screen.getByLabelText(/^name$/i), "Pier rail");
    await user.click(screen.getByRole("button", { name: /^create location$/i }));

    expect(screen.getByText(DUPLICATE_LOCATION_ID_MESSAGE)).toBeInTheDocument();
  });

  it("calls onCreate with trimmed name and id", async () => {
    const user = setupUser();
    const onCreate = vi.fn();
    render(
      <CreateLocationDialog
        open
        storyTitle="Moonlit Crossing"
        setName="Harbor pier"
        setId="harbor_pier"
        existingLocationIds={[]}
        onOpenChange={() => {}}
        onCreate={onCreate}
      />,
    );

    await user.type(screen.getByLabelText(/^name$/i), "Pier rail");
    await user.click(screen.getByRole("button", { name: /^create location$/i }));

    expect(onCreate).toHaveBeenCalledWith({
      name: "Pier rail",
      id: "pier_rail",
      idOverride: false,
    });
  });
});