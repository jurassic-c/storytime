import { readSceneRules } from "@storytime/schema";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";

import { SceneRulesShell } from "./scene-rules-shell.js";

function sceneRulesDocument(): StoryGraphDocument {
  const sceneId = "scene_1";
  const entryBeatId = "entry";
  return {
    formatVersion: 1,
    id: "story_scene_rules",
    title: "Scene rules",
    version: "1.0.0",
    entry: { actId: "act", sceneId, beatId: entryBeatId },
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
        name: "Harbor",
        title: "Harbor",
        entryBeatId,
        sceneRules: [
          {
            id: "rule_entry",
            on: "beat.entered",
            when: { beatId: entryBeatId },
            graph: { nodes: [{ id: "n_evt", type: "event" }], edges: [] },
          },
        ],
        identity: { idOverride: false },
      },
    ],
    beats: [
      {
        id: entryBeatId,
        sceneId,
        kind: "narration",
        title: "Dockside",
        body: { text: "Hi" },
        identity: { idOverride: false },
      },
    ],
    edges: { actScene: [], sceneBeat: [] },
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
  };
}

function StatefulSceneRulesShell() {
  const [document, setDocument] = useState(sceneRulesDocument());
  return (
    <SceneRulesShell
      document={document}
      sceneId="scene_1"
      onDocumentChange={setDocument}
    />
  );
}

describe("SceneRulesShell", () => {
  it("shows beat-scoped summary for beat.entered rules, not This Live Set", () => {
    render(<StatefulSceneRulesShell />);
    expect(screen.getByText(/Beat enters · Dockside/i)).toBeInTheDocument();
    expect(screen.queryByText(/This Live Set/i)).not.toBeInTheDocument();
  });

  it("adds a listener row when Add listener is clicked", async () => {
    const user = userEvent.setup();
    render(<StatefulSceneRulesShell />);

    const before = readSceneRules(sceneRulesDocument().scenes[0]!).length;
    await user.click(screen.getByRole("button", { name: /^add listener$/i }));

    expect(screen.getAllByRole("button", { name: /^delete/i }).length).toBeGreaterThan(
      before,
    );
  });
});