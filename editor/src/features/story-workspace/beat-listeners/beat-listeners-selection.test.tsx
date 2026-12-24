import { createCompleteLiveSetBeatsMigrationStamp, readBeatListeners } from "@storytime/schema";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { BeatContainer } from "@/features/story-workspace/containers/beat-container.js";
import { BeatStackedLayout } from "@/features/story-workspace/containers/beat-stacked-layout.js";
import { LiveSetBeatShell } from "@/features/story-workspace/live-set/live-set-beat-shell.js";
import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";

function documentWithTwoBeatListeners(options: {
  beatKind: StoryGraphDocument["beats"][number]["kind"];
  beatId?: string;
}): StoryGraphDocument {
  const beatId = options.beatId ?? "narr";
  const sceneId = "scene";
  const hubId = options.beatKind === "liveSet" ? beatId : "hub";
  const hostBeatId = options.beatKind === "liveSet" ? hubId : beatId;
  return {
    formatVersion: 1,
    id: "story_bl_select",
    title: "Selection",
    version: "1.0.0",
    entry: { actId: "act", sceneId, beatId: hostBeatId },
    entityAttributeDefinitions: { story: [], act: [], scene: [], beat: [], character: [] },
    acts: [{ id: "act", title: "Act", order: 1 }],
    scenes: [
      {
        id: sceneId,
        name: "Scene",
        title: "Scene",
        entryBeatId: hostBeatId,
        attachedSetIds: options.beatKind === "liveSet" ? ["stage"] : undefined,
        activeSetId: options.beatKind === "liveSet" ? "stage" : undefined,
      },
    ],
    beats: [
      {
        id: hostBeatId,
        sceneId,
        kind: options.beatKind,
        title: "Host beat",
        body:
          options.beatKind === "liveSet"
            ? { listeners: [] }
            : options.beatKind === "narration"
              ? { text: "Hi.", showContinue: true }
              : options.beatKind === "timer"
                ? { durationMs: 1000 }
                : options.beatKind === "changeActiveSet"
                  ? { setId: "stage" }
                  : { steps: [] },
        beatListeners: [
          {
            id: "bl_a",
            on: "beat.entered",
            when: { beatId: hostBeatId },
            graph: { nodes: [{ id: "n_a", type: "event" }], edges: [] },
          },
          {
            id: "bl_b",
            on: "beat.ended",
            when: { beatId: hostBeatId },
            graph: { nodes: [{ id: "n_b", type: "event" }], edges: [] },
          },
        ],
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
      sets: options.beatKind === "liveSet" ? [{ id: "stage", name: "Stage" }] : [],
    },
    authoringMeta: {
      liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
        "2026-01-01T00:00:00.000Z",
      ),
    },
  } as StoryGraphDocument;
}

function expectInspectorEvent(label: string) {
  const eventSelect = screen.getByLabelText(/^event$/i);
  const option = within(eventSelect).getByRole("option", { name: label });
  expect(option).toHaveProperty("selected", true);
}

describe("beat listener shared selection (list + inspector)", () => {
  it("BeatContainer: selecting row 2 updates inspector; add selects new row", async () => {
    const user = userEvent.setup();
    let latest = documentWithTwoBeatListeners({ beatKind: "narration" });
    function Host() {
      const [document, setDocument] = useState(latest);
      return (
        <BeatContainer
          document={document}
          beatId="narr"
          onDocumentChange={(next) => {
            latest = next;
            setDocument(next);
          }}
        />
      );
    }
    render(
      <MemoryRouter>
        <Host />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: /Select listener 2/i }));
    expectInspectorEvent(/beat ends/i);

    await user.click(screen.getByRole("button", { name: /^add listener$/i }));
    const listeners = readBeatListeners(latest.beats.find((beat) => beat.id === "narr")!);
    expect(listeners).toHaveLength(3);
    const newest = listeners[listeners.length - 1]!;
    expect(screen.getByLabelText(/^event$/i)).toHaveValue(newest.on ?? "");
  });

  it("LiveSetBeatShell: beat listener list shares selection with inspector", async () => {
    const user = userEvent.setup();
    const document = documentWithTwoBeatListeners({ beatKind: "liveSet", beatId: "hub" });
    render(
      <MemoryRouter>
        <LiveSetBeatShell document={document} beatId="hub" onDocumentChange={() => {}} />
      </MemoryRouter>,
    );

    const listenerColumn = screen.getByRole("complementary", {
      name: /characters and listeners/i,
    });
    await user.click(
      within(listenerColumn).getByRole("button", { name: /Select listener 2/i }),
    );
    expectInspectorEvent(/beat ends/i);
  });

  it("BeatStackedLayout: beat listener list shares selection across accordions", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <BeatStackedLayout
          document={documentWithTwoBeatListeners({ beatKind: "narration" })}
          beatId="narr"
          onDocumentChange={() => {}}
        />
      </MemoryRouter>,
    );

    const beatListenersSummary = screen.getByText("Beat listeners").closest("summary");
    expect(beatListenersSummary).toBeTruthy();
    await user.click(beatListenersSummary!);
    await user.click(screen.getByRole("button", { name: /Select listener 2/i }));
    const graphSummary = screen.getByText("Beat listener graph").closest("summary");
    expect(graphSummary).toBeTruthy();
    await user.click(graphSummary!);
    expectInspectorEvent(/beat ends/i);
  });
});