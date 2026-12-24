import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { createTestMinimalStoryDocument } from "../story-document-types.js";
import { createCharacterAndAttach } from "../story-graph-mutations.js";
import { CharacterAttributesFields } from "./character-attributes-fields.js";

function documentWithTwoCharacters() {
  const base = createTestMinimalStoryDocument("story_char_attr_fields");
  const sceneId = base.entry.sceneId;
  let document = createCharacterAndAttach(base, sceneId, {
    name: "Alice",
    id: "alice",
  });
  document = createCharacterAndAttach(document, sceneId, {
    name: "Bob",
    id: "bob",
  });
  return document;
}

describe("CharacterAttributesFields", () => {
  it("does not notify route when manual ID collides with another character", () => {
    const onCharacterIdChange = vi.fn();
    const onDocumentChange = vi.fn();
    const document = documentWithTwoCharacters();

    render(
      <CharacterAttributesFields
        document={document}
        characterId="alice"
        onDocumentChange={onDocumentChange}
        onCharacterIdChange={onCharacterIdChange}
      />,
    );

    const idInput = screen.getByLabelText(/^id/i);
    fireEvent.change(idInput, { target: { value: "bob" } });
    fireEvent.blur(idInput);

    expect(screen.getByText(/that id is already in use/i)).toBeInTheDocument();
    expect(onDocumentChange).not.toHaveBeenCalled();
    expect(onCharacterIdChange).not.toHaveBeenCalled();
  });

  it("notifies route after a successful ID rename", () => {
    const onCharacterIdChange = vi.fn();
    const onDocumentChange = vi.fn();
    const document = documentWithTwoCharacters();

    render(
      <CharacterAttributesFields
        document={document}
        characterId="alice"
        onDocumentChange={onDocumentChange}
        onCharacterIdChange={onCharacterIdChange}
      />,
    );

    const idInput = screen.getByLabelText(/^id/i);
    fireEvent.change(idInput, { target: { value: "alicia" } });
    fireEvent.blur(idInput);

    expect(onDocumentChange).toHaveBeenCalled();
    expect(onCharacterIdChange).toHaveBeenCalledWith("alicia");
  });
});