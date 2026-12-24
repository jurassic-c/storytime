import { createCompleteLiveSetBeatsMigrationStamp } from "@storytime/schema";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";

import { LiveSetStackedBody } from "./live-set-stacked-body.js";

function liveSetBeat(): StoryGraphDocument["beats"][number] {
  return {
    id: "live_hub",
    sceneId: "scene",
    kind: "liveSet",
    title: "Hub",
    body: {
      listeners: [
        {
          id: "lst_1",
          on: "beat.entered",
          when: { beatId: "live_hub" },
          graph: { nodes: [{ id: "n1", type: "event" }], edges: [] },
        },
      ],
    },
    beatListeners: [
      {
        id: "bl_1",
        on: "beat.entered",
        when: { beatId: "live_hub" },
        graph: {
          nodes: [
            { id: "bl_evt", type: "event" },
            {
              id: "bl_apply",
              type: "applyEffects",
              effects: [{ op: "setFlag", key: "x", value: true }],
            },
          ],
          edges: [{ id: "bl_edge", source: "bl_evt", target: "bl_apply" }],
        },
      },
    ],
    identity: { idOverride: false },
  };
}

function document(): StoryGraphDocument {
  return {
    formatVersion: 1,
    id: "story-ls-stacked",
    title: "Stacked",
    version: "1.0.0",
    entry: { actId: "act", sceneId: "scene", beatId: "live_hub" },
    entityAttributeDefinitions: {
      story: [],
      act: [],
      scene: [],
      beat: [],
      character: [],
    },
    acts: [{ id: "act", title: "Act", order: 1 }],
    scenes: [
      {
        id: "scene",
        name: "Scene",
        title: "Scene",
        entryBeatId: "live_hub",
        identity: { idOverride: false },
      },
    ],
    beats: [liveSetBeat()],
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
    authoringMeta: {
      liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
        "2026-01-01T00:00:00.000Z",
      ),
    },
  };
}

describe("LiveSetStackedBody", () => {
  it("renders Beat listeners, Follow-path listeners, and When entered accordions", () => {
    const beat = liveSetBeat();
    render(
      <MemoryRouter>
        <LiveSetStackedBody
          document={document()}
          beat={beat}
          onDocumentChange={() => {}}
        />
      </MemoryRouter>,
    );

    expect(screen.getAllByText(/^Beat listeners$/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/^Follow-path listeners$/)).toBeInTheDocument();
    expect(screen.getByText(/^When entered$/)).toBeInTheDocument();
    expect(screen.getByTestId("live-set-listener-graph-toolbar")).toBeInTheDocument();
    expect(screen.getByTestId("live-set-hub-return-footnote")).toHaveTextContent(
      /Beat listeners below run only on this beat/i,
    );
  });
});