import { render, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import type { StoryGraphDocument } from "../story-document-types.js";
import { SceneContainer } from "./scene-container.js";

const baseDocument: StoryGraphDocument = {
  formatVersion: 1,
  id: "story-bg-1",
  title: "Beat graph story",
  version: "1.0.0",
  entry: {
    actId: "story-bg-1_act_1",
    sceneId: "story-bg-1_scene_watch",
    beatId: "story-bg-1_beat_1",
  },
  acts: [{ id: "story-bg-1_act_1", title: "Act 1", order: 1 }],
  scenes: [
    {
      id: "story-bg-1_scene_watch",
      name: "Scene 1 — Watch",
      title: "Scene 1 — Watch",
      entryBeatId: "story-bg-1_beat_1",
      attributeValues: { tension_level: 2 },
    },
  ],
  beats: [
    {
      id: "story-bg-1_beat_1",
      sceneId: "story-bg-1_scene_watch",
      kind: "narration",
      title: "Bridge watch",
      body: { text: "" },
    },
  ],
  edges: {
    actScene: [
      {
        id: "story-bg-1_edge_act_scene",
        fromActId: "story-bg-1_act_1",
        toSceneId: "story-bg-1_scene_watch",
      },
    ],
    sceneBeat: [],
    beat: [],
  },
  entityAttributeDefinitions: {
    scene: [
      {
        machineName: "tension_level",
        label: "Tension level",
        valueType: "integer",
      },
    ],
    act: [],
    beat: [],
    story: [],
    character: {},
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

function renderSceneContainer(ui: ReactElement) {
  return render(<MemoryRouter>{ui}</MemoryRouter>);
}

describe("SceneContainer beat graph attributes (E-05)", () => {
  it("renders parent scene Attributes in the desktop left column", () => {
    renderSceneContainer(
      <SceneContainer
        document={baseDocument}
        sceneId="story-bg-1_scene_watch"
        selectedBeatId="story-bg-1_beat_1"
        onDocumentChange={() => {}}
        center={<p>Beat canvas</p>}
        stackLayout={false}
      />,
    );

    const beatGraphColumn = screen.getByRole("complementary", { name: /beat graph/i });
    expect(within(beatGraphColumn).getByLabelText(/^name/i)).toHaveValue("Scene 1 — Watch");
    expect(within(beatGraphColumn).getByLabelText(/^tension level$/i)).toHaveValue(2);
    expect(within(beatGraphColumn).getByText(/scene fields for all scenes/i)).toBeInTheDocument();
  });

  it("shows Manage scene fields on narrow stack layout", () => {
    renderSceneContainer(
      <SceneContainer
        document={baseDocument}
        sceneId="story-bg-1_scene_watch"
        selectedBeatId="story-bg-1_beat_1"
        onDocumentChange={() => {}}
        center={<p>Beat canvas</p>}
        stackLayout
        attributesAccordionOpen
      />,
    );

    expect(screen.getByRole("button", { name: /manage scene fields/i })).toBeInTheDocument();
    expect(screen.queryByText(/scene fields for all scenes/i)).not.toBeInTheDocument();
  });

  it("renders Sets below Attributes in the desktop left column", () => {
    renderSceneContainer(
      <SceneContainer
        document={baseDocument}
        sceneId="story-bg-1_scene_watch"
        selectedBeatId="story-bg-1_beat_1"
        onDocumentChange={() => {}}
        center={<p>Beat canvas</p>}
        stackLayout={false}
      />,
    );

    const beatGraphColumn = screen.getByRole("complementary", { name: /beat graph/i });
    const headings = within(beatGraphColumn)
      .getAllByText(/^(Beat graph|Attributes|Sets|Characters)$/i)
      .filter(
        (node) =>
          node.tagName === "P" &&
          node.className.includes("uppercase") &&
          node.className.includes("font-semibold"),
      );
    const order = headings.map((node) => node.textContent);
    expect(order).toEqual(["Beat graph", "Attributes", "Sets", "Characters"]);
    expect(within(beatGraphColumn).getByText(/no sets on this scene yet/i)).toBeInTheDocument();
  });

  it("does not render resize handles on stacked layout", () => {
    renderSceneContainer(
      <SceneContainer
        document={baseDocument}
        sceneId="story-bg-1_scene_watch"
        selectedBeatId="story-bg-1_beat_1"
        onDocumentChange={() => {}}
        center={<p>Beat canvas</p>}
        stackLayout
      />,
    );

    expect(screen.queryByTestId("sidebar-resize-left")).not.toBeInTheDocument();
  });

  it("shows Sets stacked accordion below Attributes on narrow layout", () => {
    renderSceneContainer(
      <SceneContainer
        document={baseDocument}
        sceneId="story-bg-1_scene_watch"
        selectedBeatId="story-bg-1_beat_1"
        onDocumentChange={() => {}}
        center={<p>Beat canvas</p>}
        stackLayout
      />,
    );

    const summaries = screen.getAllByText(/^(Attributes|Sets|Characters)/i);
    expect(summaries[0]?.textContent).toMatch(/^Attributes/);
    expect(summaries[1]?.textContent).toMatch(/^Sets/);
    expect(summaries[2]?.textContent).toMatch(/^Characters/);
  });

  it("passes scene id changes to onSelectedSceneIdChange", () => {
    const onSelectedSceneIdChange = vi.fn();
    renderSceneContainer(
      <SceneContainer
        document={baseDocument}
        sceneId="story-bg-1_scene_watch"
        selectedBeatId="story-bg-1_beat_1"
        onDocumentChange={() => {}}
        onSelectedSceneIdChange={onSelectedSceneIdChange}
        center={<p>Beat canvas</p>}
        stackLayout={false}
      />,
    );

    expect(onSelectedSceneIdChange).not.toHaveBeenCalled();
  });
});