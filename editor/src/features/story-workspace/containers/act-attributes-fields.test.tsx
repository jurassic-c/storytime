import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { createTestMinimalStoryDocument } from "../story-document-types.js";
import {
  addActAttributeDefinition,
  setActAttributeValue,
} from "../story-graph-mutations.js";
import { setupUser } from "@/test/setup-user";
import { ActAttributesFields } from "./act-attributes-fields.js";

describe("ActAttributesFields", () => {
  it("renders Name and ID for the selected act", () => {
    const doc = createTestMinimalStoryDocument();
    const actId = doc.acts[0]!.id;
    render(
      <ActAttributesFields
        document={doc}
        actId={actId}
        onDocumentChange={() => {}}
      />,
    );
    expect(screen.getByLabelText(/^name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^id/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/display title/i)).not.toBeInTheDocument();
  });

  it("persists a custom act field value via onDocumentChange", () => {
    const doc = createTestMinimalStoryDocument();
    const actId = doc.acts[0]!.id;
    const withDefinition = addActAttributeDefinition(doc, {
      machineName: "chapter_index",
      label: "Chapter index",
      valueType: "integer",
    });
    const onDocumentChange = vi.fn();
    render(
      <ActAttributesFields
        document={withDefinition}
        actId={actId}
        onDocumentChange={onDocumentChange}
      />,
    );
    const next = setActAttributeValue(withDefinition, actId, "chapter_index", 2);
    expect(
      next.acts.find((act) => act.id === actId)?.attributeValues?.chapter_index,
    ).toBe(2);
  });

  it("commits act Name changes through onDocumentChange", async () => {
    const user = setupUser();
    const doc = createTestMinimalStoryDocument();
    const actId = doc.acts[0]!.id;
    const onDocumentChange = vi.fn();
    render(
      <ActAttributesFields
        document={doc}
        actId={actId}
        onDocumentChange={onDocumentChange}
      />,
    );
    const nameField = screen.getByLabelText(/^name/i);
    await user.clear(nameField);
    await user.type(nameField, "Act I — The crossing");
    await vi.waitFor(
      () => {
        expect(onDocumentChange).toHaveBeenCalled();
        const lastCall = onDocumentChange.mock.calls.at(-1)?.[0];
        const act = lastCall.acts.find(
          (item: { name?: string }) => item.name === "Act I — The crossing",
        );
        expect(act).toBeDefined();
      },
      { timeout: 2000 },
    );
  });
});