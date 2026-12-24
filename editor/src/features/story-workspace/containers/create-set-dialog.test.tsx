import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { CreateSetDialog } from "./create-set-dialog.js";

describe("CreateSetDialog", () => {
  it("wraps fields in DialogBody so content is inset from the modal edges", () => {
    render(
      <CreateSetDialog
        open
        storyTitle="The Game Begins"
        sceneName="Scene entry"
        existingSetIds={[]}
        onOpenChange={() => {}}
        onCreate={() => {}}
      />,
    );

    const scope = screen.getByText(/adds the set to/i);
    expect(scope.parentElement?.className).toMatch(/px-4/);
    expect(scope.parentElement?.className).toMatch(/sm:px-5/);
  });

  it("shows duplicate set id copy", async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn();

    render(
      <CreateSetDialog
        open
        storyTitle="Moonlit Crossing"
        sceneName="Scene 1 — Watch"
        existingSetIds={["harbor_pier"]}
        onOpenChange={() => {}}
        onCreate={onCreate}
      />,
    );

    await user.clear(screen.getByLabelText(/^id$/i));
    await user.type(screen.getByLabelText(/^id$/i), "harbor_pier");
    await user.click(screen.getByRole("button", { name: /^create set$/i }));

    expect(
      screen.getByText(/that set id is already used in this story/i),
    ).toBeInTheDocument();
    expect(onCreate).not.toHaveBeenCalled();
  });
});