import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { createTestMinimalStoryDocument } from "../story-document-types.js";
import { createSetAndAttach } from "../story-graph-mutations.js";
import { SetAttributesFields } from "./set-attributes-fields.js";

function documentWithTwoSets() {
  const base = createTestMinimalStoryDocument("story_set_attr_fields");
  const sceneId = base.entry.sceneId;
  let document = createSetAndAttach(base, sceneId, {
    name: "Harbor pier",
    id: "harbor_pier",
  });
  document = createSetAndAttach(document, sceneId, {
    name: "Tavern floor",
    id: "tavern_floor",
  });
  return document;
}

describe("SetAttributesFields", () => {
  it("does not notify route when manual ID collides with another set", () => {
    const onSetIdChange = vi.fn();
    const onDocumentChange = vi.fn();
    const document = documentWithTwoSets();

    render(
      <SetAttributesFields
        document={document}
        setId="harbor_pier"
        onDocumentChange={onDocumentChange}
        onSetIdChange={onSetIdChange}
      />,
    );

    const idInput = screen.getByLabelText(/^id/i);
    fireEvent.change(idInput, { target: { value: "tavern_floor" } });
    fireEvent.blur(idInput);

    expect(screen.getByText(/that id is already in use/i)).toBeInTheDocument();
    expect(onDocumentChange).not.toHaveBeenCalled();
    expect(onSetIdChange).not.toHaveBeenCalled();
  });

  it("does not notify route when debounced Name auto-id collides with another set", () => {
    vi.useFakeTimers();
    const onSetIdChange = vi.fn();
    let document = documentWithTwoSets();
    const onDocumentChange = vi.fn((next) => {
      document = next;
    });

    const { rerender } = render(
      <SetAttributesFields
        document={document}
        setId="harbor_pier"
        onDocumentChange={onDocumentChange}
        onSetIdChange={onSetIdChange}
      />,
    );

    fireEvent.change(screen.getByLabelText(/^name/i), {
      target: { value: "Tavern floor" },
    });
    act(() => {
      vi.advanceTimersByTime(300);
    });

    rerender(
      <SetAttributesFields
        document={document}
        setId="harbor_pier"
        onDocumentChange={onDocumentChange}
        onSetIdChange={onSetIdChange}
      />,
    );

    expect(onDocumentChange).toHaveBeenCalled();
    expect(document.libraries.sets?.map((set) => set.id).sort()).toEqual([
      "harbor_pier",
      "tavern_floor",
    ]);
    expect(onSetIdChange).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("notifies route after a successful ID rename", () => {
    const onSetIdChange = vi.fn();
    const onDocumentChange = vi.fn();
    const document = documentWithTwoSets();

    render(
      <SetAttributesFields
        document={document}
        setId="harbor_pier"
        onDocumentChange={onDocumentChange}
        onSetIdChange={onSetIdChange}
      />,
    );

    const idInput = screen.getByLabelText(/^id/i);
    fireEvent.change(idInput, { target: { value: "dock_yard" } });
    fireEvent.blur(idInput);

    expect(onDocumentChange).toHaveBeenCalled();
    expect(onSetIdChange).toHaveBeenCalledWith("dock_yard");
  });
});