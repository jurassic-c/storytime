import { readListenerStateCondition, type LiveSetListener } from "@storytime/schema";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import { setupUser } from "@/test/setup-user";
import { setLiveSetListenerStateCondition } from "@/features/story-workspace/story-graph-mutations";

import { LiveSetStateConditionFields } from "./live-set-state-condition-fields.js";

function baseDocument(listener: LiveSetListener): StoryGraphDocument {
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
        identity: { idOverride: false },
      },
    ],
    beats: [
      {
        id: "hub",
        sceneId: "scene",
        kind: "liveSet",
        title: "Hub",
        body: { listeners: [listener] },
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

const listener: LiveSetListener = {
  id: "lst_1",
  on: "beat.entered",
  when: { beatId: "hub" },
  graph: { nodes: [{ id: "n_evt", type: "event" }], edges: [] },
};

function StatefulHarness() {
  const [document, setDocument] = useState(baseDocument(listener));
  const currentListener = (
    document.beats[0]!.body as { listeners: LiveSetListener[] }
  ).listeners[0]!;

  return (
    <LiveSetStateConditionFields
      document={document}
      listener={currentListener}
      onPersistCondition={(condition) => {
        setDocument((current) =>
          setLiveSetListenerStateCondition(current, "hub", currentListener.id, condition),
        );
      }}
    />
  );
}

describe("LiveSetStateConditionFields", () => {
  it("persists not-equals flag conditions with mockup field labels", async () => {
    const user = setupUser();
    const onPersistCondition = vi.fn();

    render(
      <LiveSetStateConditionFields
        document={baseDocument(listener)}
        listener={listener}
        onPersistCondition={onPersistCondition}
      />,
    );

    await user.selectOptions(screen.getByLabelText(/^operator$/i), "notEquals");
    await user.type(screen.getByPlaceholderText("bar_phase"), "bar_phase");
    await user.type(screen.getByPlaceholderText("2"), "2");

    const lastCondition = onPersistCondition.mock.calls.at(-1)?.[0];
    expect(lastCondition).toEqual({
      op: "not",
      gate: { op: "eq", source: "flag", key: "bar_phase", value: 2 },
    });
  });

  it("keeps Flag → Attribute on an empty-key row after parent re-renders", async () => {
    const user = userEvent.setup();
    render(<StatefulHarness />);

    const pathSelect = screen.getByLabelText(/^path$/i);
    await user.selectOptions(pathSelect, "attribute");
    expect(pathSelect).toHaveValue("attribute");
  });

  it("shows two rows after Add condition while the first row is still being edited", async () => {
    const user = userEvent.setup();
    render(<StatefulHarness />);

    await user.type(screen.getByLabelText(/^key$/i), "draft_key");
    await user.click(screen.getByRole("button", { name: /add condition/i }));

    expect(screen.getAllByLabelText(/^key$/i)).toHaveLength(2);
  });
});