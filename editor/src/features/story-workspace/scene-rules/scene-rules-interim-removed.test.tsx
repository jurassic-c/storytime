import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { SceneContainer } from "@/features/story-workspace/containers/scene-container.js";
import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";

const document = {
  scenes: [
    {
      id: "scene_1",
      name: "Scene",
      entryBeatId: "beat_1",
      attachedSetIds: [],
      attachedCharacterIds: [],
      sceneRules: [{ id: "r1", graph: { nodes: [], edges: [] } }],
    },
  ],
  beats: [],
  libraries: { characters: [], sets: [] },
  entityAttributeDefinitions: {
    story: [],
    act: [],
    scene: [],
    beat: [],
    character: [],
    location: [],
  },
} as unknown as StoryGraphDocument;

describe("Phase 03a interim messaging removed", () => {
  it("scene beat graph shows scene rules teaser, not interim banner copy", () => {
    render(
      <MemoryRouter>
        <SceneContainer
          document={document}
          sceneId="scene_1"
          storyId="story_1"
          selectedBeatId={null}
          onDocumentChange={() => {}}
          center={<div>canvas</div>}
        />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("scene-rules-teaser")).toBeInTheDocument();
    expect(
      screen.queryByText(/Scene-wide effects still run from Live Set listeners/i),
    ).not.toBeInTheDocument();
  });
});