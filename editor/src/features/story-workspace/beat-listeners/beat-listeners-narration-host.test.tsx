import { createCompleteLiveSetBeatsMigrationStamp, readBeatListeners } from "@storytime/schema";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { BeatContainer } from "@/features/story-workspace/containers/beat-container.js";
import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";

function convertedNarrationDocument(): StoryGraphDocument {
  return {
    formatVersion: 1,
    id: "story_bl_narration",
    title: "Narration beat listeners",
    version: "1.0.0",
    entry: { actId: "act", sceneId: "scene", beatId: "narr" },
    entityAttributeDefinitions: { story: [], act: [], scene: [], beat: [], character: [] },
    acts: [{ id: "act", title: "Act", order: 1 }],
    scenes: [
      {
        id: "scene",
        name: "Scene",
        title: "Scene",
        entryBeatId: "narr",
        sceneRules: [],
      },
    ],
    beats: [
      {
        id: "narr",
        sceneId: "scene",
        kind: "narration",
        title: "Opening",
        body: { text: "Hello.", showContinue: true },
        beatListeners: [],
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
    authoringMeta: {
      liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
        "2026-01-01T00:00:00.000Z",
      ),
    },
  } as StoryGraphDocument;
}

describe("Beat listeners on narration beat (converted)", () => {
  it("adds a listener row through BeatContainer with stateful document", async () => {
    const user = userEvent.setup();
    let latest = convertedNarrationDocument();
    function StatefulNarrationBeatEditor() {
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
        <StatefulNarrationBeatEditor />
      </MemoryRouter>,
    );

    expect(screen.getByText(/^Beat listeners$/i)).toBeInTheDocument();
    const before = readBeatListeners(latest.beats.find((beat) => beat.id === "narr")!);
    await user.click(screen.getByRole("button", { name: /^add listener$/i }));
    const after = readBeatListeners(latest.beats.find((beat) => beat.id === "narr")!);
    expect(after.length).toBe(before.length + 1);
  });
});