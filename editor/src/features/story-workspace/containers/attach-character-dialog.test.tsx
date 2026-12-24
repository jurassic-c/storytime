import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { AttachCharacterDialog } from "./attach-character-dialog.js";

const library = [
  { id: "alice", name: "Alice", identity: { idOverride: false } },
  { id: "bob", name: "Bob", identity: { idOverride: false } },
  { id: "captain_mara", name: "Captain Mara", identity: { idOverride: false } },
];

describe("AttachCharacterDialog", () => {
  it("filters by name or id and excludes characters already on the scene", () => {
    render(
      <AttachCharacterDialog
        open
        libraryCharacters={library}
        attachedCharacterIds={["bob"]}
        onOpenChange={() => {}}
        onAttach={() => {}}
      />,
    );

    expect(screen.queryByRole("option", { name: /bob/i })).not.toBeInTheDocument();
    expect(screen.getByRole("option", { name: /alice/i })).toBeInTheDocument();

    const search = screen.getByLabelText(/^search$/i);
    expect(search).toBeEnabled();
  });

  it("shows empty library copy and opens create dialog from footer", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const onRequestCreateCharacter = vi.fn();

    render(
      <AttachCharacterDialog
        open
        libraryCharacters={[]}
        attachedCharacterIds={[]}
        onOpenChange={onOpenChange}
        onAttach={() => {}}
        onRequestCreateCharacter={onRequestCreateCharacter}
      />,
    );

    expect(screen.getByText(/no characters in this story yet/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^attach character$/i })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: /^create character$/i }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onRequestCreateCharacter).toHaveBeenCalled();
  });

  it("shows all-on-scene empty state", () => {
    render(
      <AttachCharacterDialog
        open
        libraryCharacters={library}
        attachedCharacterIds={library.map((character) => character.id)}
        onOpenChange={() => {}}
        onAttach={() => {}}
      />,
    );

    expect(screen.getByText(/every character is already on this scene/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^attach character$/i })).toBeDisabled();
  });

  it("filters options and attaches selected character", async () => {
    const user = userEvent.setup();
    const onAttach = vi.fn();

    render(
      <AttachCharacterDialog
        open
        libraryCharacters={library}
        attachedCharacterIds={[]}
        onOpenChange={() => {}}
        onAttach={onAttach}
      />,
    );

    await user.type(screen.getByLabelText(/^search$/i), "mara");
    expect(screen.queryByRole("option", { name: /alice/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole("option", { name: /captain mara/i }));

    await user.click(screen.getByRole("button", { name: /^attach character$/i }));
    expect(onAttach).toHaveBeenCalledWith("captain_mara");
  });
});