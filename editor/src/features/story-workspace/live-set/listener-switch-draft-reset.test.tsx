import type { LiveSetListener } from "@storytime/schema";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import { SceneRulesListenerInspector } from "@/features/story-workspace/scene-rules/scene-rules-listener-inspector.js";

import { LiveSetListenerInspector } from "./live-set-listener-inspector.js";

function listener(id: string): LiveSetListener {
  return {
    id,
    on: "beat.entered",
    when: { beatId: "hub" },
    graph: { nodes: [{ id: "n_evt", type: "event" }], edges: [] },
  };
}

function twoListenerDocument(): StoryGraphDocument {
  return {
    formatVersion: 1,
    id: "story",
    title: "Story",
    version: "1.0.0",
    entry: { actId: "act", sceneId: "scene", beatId: "hub" },
    entityAttributeDefinitions: { story: [], act: [], scene: [], beat: [], character: [] },
    acts: [{ id: "act", title: "Act", order: 1 }],
    scenes: [
      {
        id: "scene",
        name: "Scene",
        title: "Scene",
        entryBeatId: "hub",
        sceneRules: [listener("rule_1"), listener("rule_2")],
        identity: { idOverride: false },
      },
    ],
    beats: [
      {
        id: "hub",
        sceneId: "scene",
        kind: "liveSet",
        title: "Hub",
        body: { listeners: [listener("lst_1"), listener("lst_2")] },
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
  };
}

function LiveSetHost() {
  const [document, setDocument] = useState(twoListenerDocument());
  const [selected, setSelected] = useState(0);
  const listeners = (document.beats[0]!.body as { listeners: LiveSetListener[] }).listeners;
  return (
    <>
      <button type="button" onClick={() => setSelected(1)}>
        Select listener 2
      </button>
      <LiveSetListenerInspector
        document={document}
        liveSetBeatId="hub"
        listener={listeners[selected]!}
        onDocumentChange={setDocument}
      />
    </>
  );
}

function SceneRulesHost() {
  const [document, setDocument] = useState(twoListenerDocument());
  const [selected, setSelected] = useState(0);
  const rules = document.scenes[0]!.sceneRules as LiveSetListener[];
  return (
    <>
      <button type="button" onClick={() => setSelected(1)}>
        Select listener 2
      </button>
      <SceneRulesListenerInspector
        document={document}
        sceneId="scene"
        listener={rules[selected]!}
        onDocumentChange={setDocument}
      />
    </>
  );
}

describe.each([
  ["Live Set", LiveSetHost],
  ["Scene rules", SceneRulesHost],
])("%s listener switch", (_name, Host) => {
  it("does not carry a draft condition row to the next listener", async () => {
    const user = userEvent.setup();
    render(<Host />);

    await user.selectOptions(screen.getByLabelText(/^path$/i), "attribute");
    expect(screen.getByLabelText(/^path$/i)).toHaveValue("attribute");

    await user.click(screen.getByRole("button", { name: /select listener 2/i }));

    expect(screen.getByLabelText(/^path$/i)).toHaveValue("flag");
  });
});
