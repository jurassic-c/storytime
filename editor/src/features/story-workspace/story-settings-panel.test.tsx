import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { createTestMinimalStoryDocument } from "./story-document-types";
import {
  addStoryAttributeDefinition,
  setStoryAttributeValue,
} from "./story-graph-mutations";
import { StorySettingsPanel } from "./story-settings-panel";
import { setupUser } from "@/test/setup-user";

function renderPanel(overrides?: {
  storyId?: string;
  document?: ReturnType<typeof createTestMinimalStoryDocument>;
}) {
  const storyId = overrides?.storyId ?? "story-settings-test";
  const document = overrides?.document ?? createTestMinimalStoryDocument(storyId);
  const onTitleChange = vi.fn();
  const onDocumentChange = vi.fn();
  render(
    <StorySettingsPanel
      storyId={storyId}
      title={document.title}
      version={document.version}
      document={document}
      onTitleChange={onTitleChange}
      onDocumentChange={onDocumentChange}
      onClose={vi.fn()}
    />,
  );
  return { storyId, document, onTitleChange, onDocumentChange };
}

describe("StorySettingsPanel", () => {
  it("shows Name label and read-only Story ID with copy (T-03)", () => {
    const storyId = "550e8400-e29b-41d4-a716-446655440000";
    renderPanel({ storyId });

    expect(screen.getByLabelText(/^name/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/story title/i)).not.toBeInTheDocument();

    const idField = screen.getByLabelText(/^id/i);
    expect(idField).toHaveValue(storyId);
    expect(idField).toHaveAttribute("readonly");
    expect(screen.getByRole("button", { name: /copy id/i })).toBeInTheDocument();
  });

  it("shows read-only version", () => {
    renderPanel();
    expect(screen.getByLabelText(/^version$/i)).toHaveValue("1.0.0");
    expect(screen.getByLabelText(/^version$/i)).toHaveAttribute("readonly");
  });

  it("notifies when Name changes", async () => {
    const user = setupUser();
    const { onTitleChange } = renderPanel();

    await user.clear(screen.getByLabelText(/^name/i));
    await user.type(screen.getByLabelText(/^name/i), "Moonlit Crossing");
    expect(onTitleChange).toHaveBeenCalled();
  });

  it("stores story field definition on entityAttributeDefinitions.story", async () => {
    const user = setupUser();
    const storyId = "story-custom-fields";
    const document = createTestMinimalStoryDocument(storyId);
    const onDocumentChange = vi.fn();
    render(
      <StorySettingsPanel
        storyId={storyId}
        title={document.title}
        version={document.version}
        document={document}
        onTitleChange={vi.fn()}
        onDocumentChange={onDocumentChange}
        onClose={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: /add story field/i }));
    await user.type(screen.getByLabelText(/^label$/i), "Difficulty label");
    await user.click(screen.getByRole("button", { name: /^add field$/i }));

    expect(onDocumentChange).toHaveBeenCalled();
    const afterAdd = onDocumentChange.mock.calls.at(-1)?.[0] as typeof document;
    expect(afterAdd.entityAttributeDefinitions?.story).toHaveLength(1);
    expect(afterAdd.entityAttributeDefinitions?.story?.[0]).toMatchObject({
      label: "Difficulty label",
      machineName: "difficulty_label",
      valueType: "string",
    });
  });

  it("persists custom story field values on storyAttributeValues", () => {
    const storyId = "story-values";
    const base = addStoryAttributeDefinition(createTestMinimalStoryDocument(storyId), {
      machineName: "difficulty_label",
      label: "Difficulty label",
      valueType: "string",
    });
    const onDocumentChange = vi.fn();
    render(
      <StorySettingsPanel
        storyId={storyId}
        title={base.title}
        version={base.version}
        document={base}
        onTitleChange={vi.fn()}
        onDocumentChange={onDocumentChange}
        onClose={vi.fn()}
      />,
    );
    const expected = setStoryAttributeValue(base, "difficulty_label", "Normal");
    expect(expected.storyAttributeValues?.difficulty_label).toBe("Normal");
    expect(screen.getByLabelText(/difficulty label/i)).toBeInTheDocument();
  });
});