import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import {
  CreateCharacterDialog,
  DUPLICATE_CHARACTER_ID_MESSAGE,
} from "./create-character-dialog.js";

describe("CreateCharacterDialog", () => {
  it("shows duplicate character id copy", async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn();

    render(
      <CreateCharacterDialog
        open
        storyTitle="Moonlit Crossing"
        sceneName="Scene 1 — Watch"
        existingCharacterIds={["alice"]}
        onOpenChange={() => {}}
        onCreate={onCreate}
      />,
    );

    await user.clear(screen.getByLabelText(/^id$/i));
    await user.type(screen.getByLabelText(/^id$/i), "alice");
    await user.click(screen.getByRole("button", { name: /^create character$/i }));

    expect(screen.getByText(DUPLICATE_CHARACTER_ID_MESSAGE)).toBeInTheDocument();
    expect(onCreate).not.toHaveBeenCalled();
  });

  it("leaves ID empty for non-Latin name until author sets ID manually", async () => {
    const user = userEvent.setup();

    render(
      <CreateCharacterDialog
        open
        storyTitle="Story"
        sceneName="Scene"
        existingCharacterIds={[]}
        onOpenChange={() => {}}
        onCreate={() => {}}
      />,
    );

    await user.type(screen.getByLabelText(/^name$/i), "渡边");
    expect(screen.getByLabelText(/^id$/i)).toHaveValue("");

    await user.click(screen.getByRole("button", { name: /^create character$/i }));
    expect(screen.getByText(/set a valid id in snake_case/i)).toBeInTheDocument();
  });

  it("does not clobber manually edited ID when name changes", async () => {
    const user = userEvent.setup();

    render(
      <CreateCharacterDialog
        open
        storyTitle="Story"
        sceneName="Scene"
        existingCharacterIds={[]}
        onOpenChange={() => {}}
        onCreate={() => {}}
      />,
    );

    await user.clear(screen.getByLabelText(/^id$/i));
    await user.type(screen.getByLabelText(/^id$/i), "custom_guard");
    await user.type(screen.getByLabelText(/^name$/i), "Town Guard");
    expect(screen.getByLabelText(/^id$/i)).toHaveValue("custom_guard");
  });
});