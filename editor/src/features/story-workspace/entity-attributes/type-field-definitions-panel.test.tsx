import { defaultEntityAttributeDefinitions, parseStoryDocument } from "@storytime/schema";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { TypeFieldDefinitionsPanel } from "./type-field-definitions-panel.js";

const testDocument = parseStoryDocument({
  formatVersion: 1,
  id: "story_panel",
  title: "Story",
  version: "1.0.0",
  entry: { actId: "act_1", sceneId: "scene_1", beatId: "beat_1" },
  acts: [{ id: "act_1", name: "Act" }],
  scenes: [{ id: "scene_1", name: "Scene", entryBeatId: "beat_1" }],
  beats: [
    { id: "beat_1", sceneId: "scene_1", kind: "narration", name: "Beat", body: { text: "Hi" } },
  ],
  edges: { actScene: [], sceneBeat: [], beat: [] },
  entityAttributeDefinitions: defaultEntityAttributeDefinitions(),
  libraries: {
    characters: [],
    attributes: [],
    objects: [],
    plotElements: [],
    locations: [],
    flags: [],
    assets: [],
  },
  randomEncounterAllowances: [],
});

describe("TypeFieldDefinitionsPanel", () => {
  it("shows manage scene fields on compact stacked layout", async () => {
    const user = userEvent.setup();
    render(
      <TypeFieldDefinitionsPanel
        storyTitle="Story"
        document={testDocument}
        definitions={[]}
        compactActions
        onAdd={vi.fn()}
        onUpdate={vi.fn()}
        onRemove={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: /manage scene fields/i }));
    expect(screen.getByRole("button", { name: /add scene field/i })).toBeVisible();
  });

  it("shows desktop expander title when not compact", () => {
    render(
      <TypeFieldDefinitionsPanel
        storyTitle="Story"
        document={testDocument}
        definitions={[
          {
            machineName: "tension_level",
            label: "Tension level",
            valueType: "integer",
          },
        ]}
        onAdd={vi.fn()}
        onUpdate={vi.fn()}
        onRemove={vi.fn()}
      />,
    );

    expect(screen.getByText(/scene fields for all scenes/i)).toBeInTheDocument();
    expect(screen.getByText("Tension level")).toBeInTheDocument();
  });

  it("allows remove when scenes have values but no story references", async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();
    const documentWithValue = parseStoryDocument({
      ...testDocument,
      scenes: [
        {
          id: "scene_1",
          name: "Scene",
          entryBeatId: "beat_1",
          attributeValues: { tension_level: 0 },
        },
      ],
      entityAttributeDefinitions: {
        ...defaultEntityAttributeDefinitions(),
        scene: [
          { machineName: "tension_level", label: "Tension level", valueType: "integer" },
        ],
      },
    });

    render(
      <TypeFieldDefinitionsPanel
        storyTitle="Story"
        document={documentWithValue}
        definitions={[
          {
            machineName: "tension_level",
            label: "Tension level",
            valueType: "integer",
          },
        ]}
        onAdd={vi.fn()}
        onUpdate={vi.fn()}
        onRemove={onRemove}
      />,
    );

    await user.click(screen.getByRole("button", { name: /^remove$/i }));
    expect(onRemove).toHaveBeenCalledWith("tension_level");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});