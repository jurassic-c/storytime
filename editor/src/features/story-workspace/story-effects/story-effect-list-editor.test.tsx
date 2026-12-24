import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import { setupUser } from "@/test/setup-user";

import { StoryEffectListEditor } from "./story-effect-list-editor.js";

function documentFixture(): StoryGraphDocument {
  return {
    formatVersion: 1,
    id: "story_effects_ui",
    title: "Effects UI",
    version: "1.0.0",
    entry: { actId: "act", sceneId: "scene", beatId: "beat" },
    entityAttributeDefinitions: {
      story: [],
      act: [],
      scene: [
        { machineName: "visit_count", label: "Visit count", valueType: "integer" },
        { machineName: "chosen_option", label: "Chosen option", valueType: "string" },
      ],
      beat: [],
      character: [],
    },
    acts: [{ id: "act", title: "Act", order: 1 }],
    scenes: [{ id: "scene", name: "Scene", title: "Scene", entryBeatId: "beat" }],
    beats: [],
    edges: { actScene: [], sceneBeat: [], beat: [] },
    libraries: {
      characters: [],
      attributes: [],
      objects: [],
      plotElements: [],
      locations: [],
      flags: [],
      assets: [],
      sets: [],
    },
    randomEncounterAllowances: [],
  };
}

describe("StoryEffectListEditor", () => {
  it("reorders rows and surfaces type-mismatch inline error for increment on string attribute", async () => {
    const user = setupUser();
    const onEffectsChange = vi.fn();
    const effects = [
      { op: "increment" as const, key: "scenes.scene.visit_count", delta: 1 },
      { op: "setFlag" as const, key: "armed", value: true },
    ];

    const { rerender } = render(
      <StoryEffectListEditor
        document={documentFixture()}
        effects={effects}
        onEffectsChange={onEffectsChange}
      />,
    );

    await user.click(screen.getAllByRole("button", { name: /move effect down/i })[0]!);
    expect(onEffectsChange).toHaveBeenCalledWith([
      { op: "setFlag", key: "armed", value: true },
      { op: "increment", key: "scenes.scene.visit_count", delta: 1 },
    ]);

    rerender(
      <StoryEffectListEditor
        document={documentFixture()}
        effects={[
          { op: "increment", key: "scenes.scene.chosen_option", delta: 1 },
        ]}
        onEffectsChange={onEffectsChange}
      />,
    );

    expect(
      screen.getByText(/increment needs a numeric attribute — chosen_option is not numeric/i),
    ).toBeInTheDocument();
  });
});