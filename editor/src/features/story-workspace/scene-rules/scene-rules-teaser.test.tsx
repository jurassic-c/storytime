import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";

import { SceneRulesTeaser } from "./scene-rules-teaser";

const document = {
  scenes: [
    {
      id: "scene_1",
      name: "Scene",
      entryBeatId: "beat_1",
      attachedSetIds: [],
      attachedCharacterIds: [],
      sceneRules: [],
    },
  ],
  beats: [],
} as unknown as StoryGraphDocument;

describe("SceneRulesTeaser", () => {
  it("shows scene rules entry and scope helper", () => {
    render(
      <MemoryRouter>
        <SceneRulesTeaser document={document} sceneId="scene_1" storyId="story_1" />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("scene-rules-teaser")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /edit scene rules/i })).toHaveAttribute(
      "href",
      "/stories/story_1/scenes/scene_1/scene-rules",
    );
  });
});