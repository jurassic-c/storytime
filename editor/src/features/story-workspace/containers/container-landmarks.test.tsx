import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import type { StoryGraphDocument } from "../story-document-types.js";
import { BeatContainer } from "./beat-container.js";
import { SceneContainer } from "./scene-container.js";
import { StoryContainer } from "./story-container.js";

const minimalDocument: StoryGraphDocument = {
  formatVersion: 1,
  id: "story-lm-1",
  title: "Landmarks",
  version: "1.0.0",
  entry: {
    actId: "story-lm-1_act_1",
    sceneId: "story-lm-1_scene_1",
    beatId: "story-lm-1_beat_narration",
  },
  acts: [{ id: "story-lm-1_act_1", title: "Act 1", order: 1 }],
  scenes: [
    {
      id: "story-lm-1_scene_1",
      title: "Harbor",
      entryBeatId: "story-lm-1_beat_narration",
    },
  ],
  beats: [
    {
      id: "story-lm-1_beat_narration",
      sceneId: "story-lm-1_scene_1",
      kind: "narration",
      title: "Watch",
      body: { text: "" },
    },
    {
      id: "story-lm-1_beat_choice",
      sceneId: "story-lm-1_scene_1",
      kind: "choice",
      title: "Fork",
      body: { promptText: "" },
    },
  ],
  edges: {
    actScene: [
      {
        id: "story-lm-1_edge_act_scene",
        fromActId: "story-lm-1_act_1",
        toSceneId: "story-lm-1_scene_1",
      },
    ],
    sceneBeat: [],
    beat: [],
  },
  libraries: {
    characters: [],
    attributes: [],
    objects: [],
    plotElements: [],
    locations: [],
    sets: [],
    flags: [],
    assets: [],
  },
  randomEncounterAllowances: [],
};

describe("workspace container landmarks (T-15)", () => {
  it("story desktop exposes Story workspace region and Structure / Selected scene complementaries", () => {
    render(
      <StoryContainer
        document={minimalDocument}
        selectedSceneId="story-lm-1_scene_1"
        selectedActId={null}
        onEntryBeatChange={() => {}}
        onEditBeats={() => {}}
        onDocumentChange={() => {}}
        center={<p>Act scene graph</p>}
        stackLayout={false}
      />,
    );

    expect(screen.getByRole("region", { name: /story workspace/i })).toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: /^structure$/i })).toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: /selected scene/i })).toBeInTheDocument();
  });

  it("scene desktop exposes Scene workspace region and Beat graph / Highlighted beat complementaries", () => {
    render(
      <MemoryRouter>
        <SceneContainer
          document={minimalDocument}
          sceneId="story-lm-1_scene_1"
          selectedBeatId="story-lm-1_beat_narration"
          onDocumentChange={() => {}}
          center={<p>Beat canvas</p>}
          stackLayout={false}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole("region", { name: /scene workspace/i })).toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: /beat graph/i })).toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: /highlighted beat/i })).toBeInTheDocument();
  });

  it("narration beat container exposes Attachments and Reactions complementaries at desktop", () => {
    render(
      <MemoryRouter>
        <BeatContainer
          document={minimalDocument}
          beatId="story-lm-1_beat_narration"
          onDocumentChange={() => {}}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole("complementary", { name: /^attachments$/i })).toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: /^attributes$/i })).toBeInTheDocument();
  });

  it("choice beat container exposes Characters and Attributes complementaries at desktop", () => {
    render(
      <MemoryRouter>
        <BeatContainer
          document={minimalDocument}
          beatId="story-lm-1_beat_choice"
          onDocumentChange={() => {}}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole("complementary", { name: /^characters$/i })).toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: /^attributes$/i })).toBeInTheDocument();
  });
});