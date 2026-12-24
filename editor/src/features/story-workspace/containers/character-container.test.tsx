import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { createTestMinimalStoryDocument } from "../story-document-types.js";
import { createCharacterAndAttach } from "../story-graph-mutations.js";
import { CharacterContainer } from "./character-container.js";

describe("CharacterContainer", () => {
  const base = createTestMinimalStoryDocument("char-container");
  const sceneId = base.entry.sceneId;
  const document = createCharacterAndAttach(base, sceneId, {
    name: "Alice",
    id: "alice",
  });

  it("renders editable identity fields and character field definitions expander", () => {
    render(
      <CharacterContainer
        document={document}
        characterId="alice"
        onDocumentChange={() => {}}
      />,
    );

    expect(screen.getByRole("heading", { level: 2, name: /alice/i })).toBeInTheDocument();
    const idInput = screen.getByLabelText(/^id/i);
    expect(idInput).not.toHaveAttribute("readonly");
    expect(idInput).toHaveValue("alice");
    expect(screen.getByText(/character fields for all characters/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /add character field/i })).toBeInTheDocument();
  });

  it("commits Name changes via setCharacterName", () => {
    vi.useFakeTimers();
    const onDocumentChange = vi.fn();
    render(
      <CharacterContainer
        document={document}
        characterId="alice"
        onDocumentChange={onDocumentChange}
      />,
    );

    const nameInput = screen.getByLabelText(/^name/i);
    fireEvent.change(nameInput, { target: { value: "Alicia" } });
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(onDocumentChange).toHaveBeenCalled();
    const next = onDocumentChange.mock.calls.at(-1)![0] as typeof document;
    expect(next.libraries.characters?.[0]?.name).toBe("Alicia");
    vi.useRealTimers();
  });
});