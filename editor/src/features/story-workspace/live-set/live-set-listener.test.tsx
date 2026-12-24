import { createCompleteLiveSetBeatsMigrationStamp } from "@storytime/schema";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import { setupUser } from "@/test/setup-user";

import { LiveSetBeatShell } from "./live-set-beat-shell.js";

function liveSetDocument(): StoryGraphDocument {
  const sceneId = "scene";
  const liveHubId = "live_hub";
  const targetId = "target_narration";
  return {
    formatVersion: 1,
    id: "story-ls-follow",
    title: "Live Set follow",
    version: "1.0.0",
    entry: { actId: "act", sceneId, beatId: liveHubId },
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
        id: sceneId,
        name: "Scene",
        title: "Scene",
        entryBeatId: liveHubId,
        identity: { idOverride: false },
      },
    ],
    beats: [
      {
        id: liveHubId,
        sceneId,
        kind: "liveSet",
        title: "Hub",
        body: { listeners: [] },
        identity: { idOverride: false },
      },
      {
        id: targetId,
        sceneId,
        kind: "narration",
        title: "After follow",
        body: { text: "You arrived." },
        identity: { idOverride: false },
      },
    ],
    edges: {
      actScene: [],
      sceneBeat: [],
      beat: [
        {
          id: "edge_hub_target",
          fromBeatId: liveHubId,
          toBeatId: targetId,
          label: "Story chain",
        },
      ],
    },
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

describe("LiveSetBeatShell listener authoring", () => {
  it("adds a listener and lists outgoing follow paths", async () => {
    const user = setupUser();
    const onDocumentChange = vi.fn();
    render(
      <MemoryRouter>
        <LiveSetBeatShell
          document={liveSetDocument()}
          beatId="live_hub"
          storyId="story-ls-follow"
          onDocumentChange={onDocumentChange}
        />
      </MemoryRouter>,
    );

    const addButtons = screen.getAllByRole("button", { name: /^add listener$/i });
    await user.click(addButtons[addButtons.length - 1]!);
    expect(onDocumentChange).toHaveBeenCalled();
    const next = onDocumentChange.mock.calls.at(-1)?.[0] as StoryGraphDocument;
    expect(next.beats.find((beat) => beat.id === "live_hub")?.body).toMatchObject({
      listeners: [expect.objectContaining({ on: "beat.entered" })],
    });
  });

  it("shows empty follow path copy when no outgoing paths exist", async () => {
    const doc = liveSetDocument();
    doc.edges.beat = [];
    render(
      <MemoryRouter>
        <LiveSetBeatShell
          document={{
            ...doc,
            beats: doc.beats.map((beat) =>
              beat.id === "live_hub"
                ? {
                    ...beat,
                    body: {
                      listeners: [
                        {
                          id: "lst_1",
                          on: "beat.entered",
                          when: { beatId: "live_hub" },
                          graph: { nodes: [{ id: "n_evt", type: "event" }], edges: [] },
                        },
                      ],
                    },
                  }
                : beat,
            ),
          }}
          beatId="live_hub"
          onDocumentChange={() => {}}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText(/no outgoing paths from this live set yet/i)).toBeInTheDocument();
    expect(screen.getByText(/add path on scene graph/i)).toBeInTheDocument();
  });

  it("does not show apply effects on follow-path listener inspector", () => {
    const doc = liveSetDocument();
    render(
      <MemoryRouter>
        <LiveSetBeatShell
          document={{
            ...doc,
            beats: doc.beats.map((beat) =>
              beat.id === "live_hub"
                ? {
                    ...beat,
                    body: {
                      listeners: [
                        {
                          id: "lst_1",
                          on: "beat.entered",
                          when: { beatId: "live_hub" },
                          graph: { nodes: [{ id: "n_evt", type: "event" }], edges: [] },
                        },
                      ],
                    },
                  }
                : beat,
            ),
          }}
          beatId="live_hub"
          onDocumentChange={() => {}}
        />
      </MemoryRouter>,
    );

    expect(screen.queryByRole("heading", { name: /^apply effects$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^add effect$/i })).not.toBeInTheDocument();
    expect(screen.getByTestId("live-set-listener-graph-toolbar")).toHaveAttribute(
      "data-toolbar-mode",
      "followPathListeners",
    );
    const toolbar = screen.getByTestId("live-set-listener-graph-toolbar");
    expect(within(toolbar).getByText(/^Follow path$/)).toBeInTheDocument();
    expect(within(toolbar).queryByText(/^Apply effects$/)).not.toBeInTheDocument();
  });

  it("shows state condition fields when a follow-path listener is selected", async () => {
    const user = setupUser();
    const doc = liveSetDocument();
    render(
      <MemoryRouter>
        <LiveSetBeatShell
          document={{
            ...doc,
            beats: doc.beats.map((beat) =>
              beat.id === "live_hub"
                ? {
                    ...beat,
                    body: {
                      listeners: [
                        {
                          id: "lst_1",
                          on: "beat.entered",
                          when: { beatId: "live_hub" },
                          graph: { nodes: [{ id: "n_evt", type: "event" }], edges: [] },
                        },
                      ],
                    },
                  }
                : beat,
            ),
          }}
          beatId="live_hub"
          onDocumentChange={() => {}}
        />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: /Select listener 1/i }));
    const inspector = screen.getByRole("heading", { name: /listener inspector/i }).parentElement!;
    expect(within(inspector).getByText(/^state condition$/i)).toBeInTheDocument();
    expect(within(inspector).getByLabelText(/^path$/i)).toBeInTheDocument();
    expect(within(inspector).getByLabelText(/^operator$/i)).toBeInTheDocument();
  });

  it("removes legacy apply effects from the follow-path inspector", async () => {
    const user = setupUser();
    const onDocumentChange = vi.fn();
    const doc = liveSetDocument();
    render(
      <MemoryRouter>
        <LiveSetBeatShell
          document={{
            ...doc,
            beats: doc.beats.map((beat) =>
              beat.id === "live_hub"
                ? {
                    ...beat,
                    body: {
                      listeners: [
                        {
                          id: "lst_apply",
                          on: "beat.entered",
                          when: { beatId: "live_hub" },
                          graph: {
                            nodes: [
                              { id: "n_evt", type: "event" },
                              {
                                id: "n_apply",
                                type: "applyEffects",
                                effects: [{ op: "setFlag", key: "legacy", value: true }],
                              },
                              { id: "n_fp", type: "followPath", edgeId: "edge_hub_target" },
                            ],
                            edges: [
                              { id: "e1", source: "n_evt", target: "n_apply" },
                              { id: "e2", source: "n_apply", target: "n_fp" },
                            ],
                          },
                        },
                      ],
                    },
                  }
                : beat,
            ),
          }}
          beatId="live_hub"
          onDocumentChange={onDocumentChange}
        />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: /Select listener 1/i }));
    await user.click(screen.getByRole("button", { name: /remove apply effects/i }));
    expect(onDocumentChange).toHaveBeenCalled();
    const next = onDocumentChange.mock.calls.at(-1)?.[0] as StoryGraphDocument;
    const listener = (next.beats.find((beat) => beat.id === "live_hub")?.body as {
      listeners: Array<{
        graph?: {
          nodes: Array<{ id: string; type: string }>;
          edges: Array<{ source: string; target: string }>;
        };
      }>;
    }).listeners[0];
    expect(listener?.graph?.nodes.map((node) => node.type)).toEqual(["event", "followPath"]);
    expect(listener?.graph?.edges).toEqual([
      expect.objectContaining({ source: "n_evt", target: "n_fp" }),
    ]);
  });

  it("changes beat and follow-path selection while validation focus targets a follow listener", async () => {
    const user = setupUser();
    const document = liveSetDocument();
    const liveHubId = "live_hub";
    const hubBeat = document.beats.find((beat) => beat.id === liveHubId)!;
    hubBeat.body = {
      listeners: [
        {
          id: "lst_f1",
          on: "beat.entered",
          when: { beatId: liveHubId },
          graph: { nodes: [{ id: "n1", type: "event" }], edges: [] },
        },
        {
          id: "lst_f2",
          on: "timer.completed",
          graph: { nodes: [{ id: "n2", type: "event" }], edges: [] },
        },
      ],
    };
    hubBeat.beatListeners = [
      {
        id: "bl_1",
        on: "beat.entered",
        when: { beatId: liveHubId },
        graph: {
          nodes: [
            { id: "bl_1_event", type: "event" },
            {
              id: "bl_1_apply",
              type: "applyEffects",
              effects: [{ op: "setFlag", key: "a", value: true }],
            },
          ],
          edges: [{ id: "bl_1_edge", source: "bl_1_event", target: "bl_1_apply" }],
        },
      },
      {
        id: "bl_2",
        on: "timer.completed",
        graph: {
          nodes: [
            { id: "bl_2_event", type: "event" },
            {
              id: "bl_2_apply",
              type: "applyEffects",
              effects: [{ op: "setFlag", key: "b", value: true }],
            },
          ],
          edges: [{ id: "bl_2_edge", source: "bl_2_event", target: "bl_2_apply" }],
        },
      },
    ];

    render(
      <MemoryRouter>
        <LiveSetBeatShell
          document={document}
          beatId={liveHubId}
          validationBeatEditorFocus={{ beatId: liveHubId, listenerId: "lst_f1" }}
          onDocumentChange={() => {}}
        />
      </MemoryRouter>,
    );

    const listenersPanel = screen.getByRole("complementary", {
      name: /characters and listeners/i,
    });
    const selectTwos = within(listenersPanel).getAllByRole("button", {
      name: /^Select listener 2:/i,
    });
    await user.click(selectTwos[0]!);
    expect(screen.getByTestId("live-set-listener-graph-toolbar")).toHaveAttribute(
      "data-toolbar-mode",
      "beatListeners",
    );

    await user.click(selectTwos[1]!);
    expect(screen.getByTestId("live-set-listener-graph-toolbar")).toHaveAttribute(
      "data-toolbar-mode",
      "followPathListeners",
    );
    expect(selectTwos[1]).toHaveAttribute("aria-current", "true");
  });
});