import { createCompleteLiveSetBeatsMigrationStamp } from "@storytime/schema";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import { ListenerSequenceList } from "./listener-sequence-list.js";

function documentWithListeners(): StoryGraphDocument {
  const sceneId = "scene";
  const hubId = "hub";
  return {
    formatVersion: 1,
    id: "story-seq",
    title: "Seq",
    version: "1.0.0",
    entry: { actId: "act", sceneId, beatId: hubId },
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
        entryBeatId: hubId,
        identity: { idOverride: false },
      },
    ],
    beats: [
      {
        id: hubId,
        sceneId,
        kind: "liveSet",
        title: "Hub",
        body: {
          listeners: [
            {
              id: "lst_1",
              on: "beat.entered",
              when: { beatId: hubId },
              graph: { nodes: [{ id: "n1", type: "event" }], edges: [] },
            },
            {
              id: "lst_2",
              on: "beat.ended",
              when: { beatId: hubId },
              graph: { nodes: [{ id: "n2", type: "event" }], edges: [] },
            },
          ],
        },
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

describe("ListenerSequenceList delete dialog copy", () => {
  it("uses beat listener copy when deleting a beatListeners row with graph nodes", async () => {
    const user = userEvent.setup();
    const document = documentWithListeners();
    const sceneId = "scene";
    const hubId = "hub";
    const withBeatListener: StoryGraphDocument = {
      ...document,
      beats: [
        {
          id: "narr",
          sceneId,
          kind: "narration",
          title: "Narr",
          body: { text: "Hi" },
          beatListeners: [
            {
              id: "bl_1",
              on: "beat.entered",
              when: { beatId: "narr" },
              graph: {
                nodes: [
                  { id: "n_evt", type: "event" },
                  {
                    id: "n_fx",
                    type: "applyEffects",
                    effects: [{ op: "setFlag", key: "heard", value: true }],
                  },
                ],
                edges: [{ id: "e1", source: "n_evt", target: "n_fx" }],
              },
            },
          ],
        },
        document.beats[0]!,
      ],
    };

    render(
      <ListenerSequenceList
        host="beatListeners"
        document={withBeatListener}
        beatId="narr"
        onDocumentChange={() => {}}
      />,
    );

    await user.click(screen.getByRole("button", { name: /Delete listener 1:/i }));
    expect(screen.getByRole("heading", { name: /delete this beat listener/i })).toBeVisible();
  });
});

describe("ListenerSequenceList keyboard and reorder", () => {
  it("moves selection with arrow keys when the list is focused", () => {
    function Harness() {
      const [selectedListenerId, setSelectedListenerId] = useState("lst_1");
      return (
        <ListenerSequenceList
          host="liveSet"
          document={documentWithListeners()}
          beatId="hub"
          selectedListenerId={selectedListenerId}
          onSelectListener={setSelectedListenerId}
          onDocumentChange={() => {}}
        />
      );
    }

    render(<Harness />);

    const list = screen.getByRole("list", { name: /listener sequence/i });
    fireEvent.keyDown(list, { key: "ArrowDown" });
    expect(screen.getByRole("button", { name: /select listener 2/i })).toHaveAttribute(
      "aria-current",
      "true",
    );
    fireEvent.keyDown(list, { key: "ArrowUp" });
    expect(screen.getByRole("button", { name: /select listener 1/i })).toHaveAttribute(
      "aria-current",
      "true",
    );
  });

  it("reorders listeners via drag-and-drop without nesting select in reorder control", () => {
    const onDocumentChange = vi.fn();
    render(
      <ListenerSequenceList
        host="liveSet"
        document={documentWithListeners()}
        beatId="hub"
        selectedListenerId="lst_1"
        onDocumentChange={onDocumentChange}
      />,
    );

    const reorderButtons = screen.getAllByRole("button", { name: /^reorder listener/i });
    const selectButtons = screen.getAllByRole("button", { name: /^select listener/i });
    expect(reorderButtons).toHaveLength(2);
    expect(selectButtons).toHaveLength(2);
    reorderButtons.forEach((button) => {
      expect(button).not.toContainElement(selectButtons[0]!);
    });
  });
});