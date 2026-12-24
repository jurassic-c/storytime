import { createCompleteLiveSetBeatsMigrationStamp } from "@storytime/schema";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";

import { LiveSetBeatShell } from "./live-set-beat-shell.js";

function liveSetDocument(): StoryGraphDocument {
  return {
    formatVersion: 1,
    id: "story-ls",
    title: "Live Set",
    version: "1.0.0",
    entry: {
      actId: "act",
      sceneId: "scene",
      beatId: "live_hub",
    },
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
    beats: [
      {
        id: "live_hub",
        sceneId: "scene",
        kind: "liveSet",
        title: "Hub",
        body: { listeners: [] },
        identity: { idOverride: false },
      },
    ],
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

describe("LiveSetBeatShell", () => {
  it("renders nothing without throwing when its beat is removed while mounted", () => {
    const document = liveSetDocument();
    const { rerender, container } = render(
      <MemoryRouter>
        <LiveSetBeatShell document={document} beatId="live_hub" onDocumentChange={() => {}} />
      </MemoryRouter>,
    );

    rerender(
      <MemoryRouter>
        <LiveSetBeatShell
          document={{ ...document, beats: [] }}
          beatId="live_hub"
          onDocumentChange={() => {}}
        />
      </MemoryRouter>,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("shows empty listener copy and hearable catalog", () => {
    render(
      <MemoryRouter>
        <LiveSetBeatShell
          document={liveSetDocument()}
          beatId="live_hub"
          onDocumentChange={() => {}}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText(/no follow-path listeners yet/i)).toBeInTheDocument();
    expect(screen.getAllByText(/follow-path listeners/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/hearable in this scene/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/character enters location/i)).toBeInTheDocument();
  });

  it("does not show retired interim scope footnote when listeners exist", () => {
    const document = liveSetDocument();
    document.beats[0]!.body = {
      listeners: [
        {
          id: "lst_1",
          on: "beat.entered",
          when: { beatId: "live_hub" },
          graph: { nodes: [{ id: "n1", type: "event" }], edges: [] },
        },
      ],
    };
    render(
      <MemoryRouter>
        <LiveSetBeatShell
          document={document}
          beatId="live_hub"
          onDocumentChange={() => {}}
        />
      </MemoryRouter>,
    );

    expect(
      screen.queryByText(/Scene-wide effects still run from Live Set listeners/i),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("live-set-hub-return-footnote")).toHaveTextContent(
      /Follow path.*runs only while play is on this Live Set/i,
    );
    expect(screen.getByTestId("live-set-hub-return-footnote")).toHaveTextContent(
      /Scene rules \(scene graph\)/i,
    );
  });

  it("enables Add listener", () => {
    render(
      <MemoryRouter>
        <LiveSetBeatShell
          document={liveSetDocument()}
          beatId="live_hub"
          onDocumentChange={() => {}}
        />
      </MemoryRouter>,
    );

    const addButtons = screen.getAllByRole("button", { name: /^add listener$/i });
    expect(addButtons.length).toBeGreaterThanOrEqual(2);
    expect(addButtons[addButtons.length - 1]).toBeEnabled();
  });

  it("shows loading skeleton when graphLoading is true", () => {
    render(
      <MemoryRouter>
        <LiveSetBeatShell
          document={liveSetDocument()}
          beatId="live_hub"
          onDocumentChange={() => {}}
          graphLoading
        />
      </MemoryRouter>,
    );

    expect(screen.getByText(/loading listener graph/i)).toBeInTheDocument();
  });
});