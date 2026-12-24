import type { LiveSetListener } from "@storytime/schema";
import { readLiveSetBody } from "@storytime/schema";
import { render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import { setupUser } from "@/test/setup-user";

import { LiveSetListenerPayloadFields } from "./live-set-listener-payload-fields.js";

function payloadFixtureDocument(listener: LiveSetListener): StoryGraphDocument {
  const sceneId = "scene";
  const liveHubId = "live_hub";
  const timerId = "timer_a";
  return {
    formatVersion: 1,
    id: "story-payload",
    title: "Payload",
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
        attachedSetIds: ["set_alpha", "set_beta"],
        attachedCharacterIds: ["alice"],
        identity: { idOverride: false },
      },
    ],
    beats: [
      {
        id: liveHubId,
        sceneId,
        kind: "liveSet",
        title: "Hub",
        body: { listeners: [listener] },
        identity: { idOverride: false },
      },
      {
        id: timerId,
        sceneId,
        kind: "timer",
        title: "Countdown",
        body: { durationSeconds: 5 },
        identity: { idOverride: false },
      },
    ],
    edges: { actScene: [], sceneBeat: [], beat: [] },
    libraries: {
      characters: [{ id: "alice", name: "Alice" }],
      attributes: [],
      objects: [],
      plotElements: [],
      locations: [
        { id: "counter", name: "Counter", setId: "set_alpha" },
        { id: "booth", name: "Booth", setId: "set_beta" },
      ],
      flags: [],
      assets: [],
      sets: [
        {
          id: "set_alpha",
          name: "Alpha set",
          locations: [{ id: "counter", name: "Counter" }],
        },
        { id: "set_beta", name: "Beta set", locations: [{ id: "booth", name: "Booth" }] },
      ],
    },
    randomEncounterAllowances: [],
  };
}

function PayloadHarness({
  initialDocument,
  liveSetBeatId,
}: {
  initialDocument: StoryGraphDocument;
  liveSetBeatId: string;
}) {
  const [document, setDocument] = useState(initialDocument);
  const beat = document.beats.find((item) => item.id === liveSetBeatId);
  const listener = beat ? readLiveSetBody(beat).listeners[0] : null;
  if (!listener) {
    return null;
  }
  return (
    <>
      <LiveSetListenerPayloadFields
        document={document}
        host={{ kind: "liveSet", beatId: liveSetBeatId }}
        listener={listener}
        onDocumentChange={setDocument}
      />
      <p data-testid="when-set-id">{listener.when?.setId ?? ""}</p>
      <p data-testid="when-location-id">{listener.when?.locationId ?? ""}</p>
      <p data-testid="when-timer-beat-id">{listener.when?.timerBeatId ?? ""}</p>
    </>
  );
}

function baseListener(overrides: Partial<LiveSetListener>): LiveSetListener {
  return {
    id: "lst_1",
    on: "timer.completed",
    graph: { nodes: [{ id: "n_evt", type: "event" }], edges: [] },
    ...overrides,
  };
}

describe("LiveSetListenerPayloadFields", () => {
  it("location Set select stays on Choose set when when.setId is unset", () => {
    const listener = baseListener({
      on: "characterEnteredSetLocation",
      when: {},
    });
    render(<PayloadHarness initialDocument={payloadFixtureDocument(listener)} liveSetBeatId="live_hub" />);

    const setSelect = document.getElementById("listener-filter-set-loc");
    expect(setSelect).toHaveValue("");
    expect(setSelect).toHaveDisplayValue("Choose set…");
  });

  it("location Set select can clear setId after choosing a set", async () => {
    const user = setupUser();
    const listener = baseListener({
      on: "characterEnteredSetLocation",
      when: { setId: "set_alpha" },
    });
    render(<PayloadHarness initialDocument={payloadFixtureDocument(listener)} liveSetBeatId="live_hub" />);

    const setSelect = document.getElementById("listener-filter-set-loc") as HTMLSelectElement;
    expect(setSelect).toHaveValue("set_alpha");

    await user.selectOptions(setSelect, "");
    expect(setSelect).toHaveValue("");
    expect(screen.getByTestId("when-set-id")).toHaveTextContent("");
  });

  it("patches when.setId and timerBeatId for timer.completed listeners", async () => {
    const user = setupUser();
    const timerListener = baseListener({ on: "timer.completed", when: {} });
    render(
      <PayloadHarness initialDocument={payloadFixtureDocument(timerListener)} liveSetBeatId="live_hub" />,
    );

    await user.selectOptions(
      document.getElementById("listener-filter-set") as HTMLSelectElement,
      "set_beta",
    );
    await user.selectOptions(screen.getByLabelText(/timer beat/i), "timer_a");

    expect(screen.getByTestId("when-set-id")).toHaveTextContent("set_beta");
    expect(screen.getByTestId("when-timer-beat-id")).toHaveTextContent("timer_a");
  });

  it("patches when.locationId when set is chosen for location listeners", async () => {
    const user = setupUser();
    const locationListener = baseListener({
      on: "characterEnteredSetLocation",
      when: { setId: "set_alpha" },
    });
    render(
      <PayloadHarness initialDocument={payloadFixtureDocument(locationListener)} liveSetBeatId="live_hub" />,
    );

    const locationSelect = screen.getByLabelText(/^location$/i);
    await user.selectOptions(locationSelect, "counter");
    expect(locationSelect).toHaveValue("counter");
    expect(screen.getByTestId("when-location-id")).toHaveTextContent("counter");
  });

  it("patches setId for character entered set stage listeners", async () => {
    const user = setupUser();
    const listener = baseListener({
      on: "characterEnteredSet",
      when: {},
    });
    render(<PayloadHarness initialDocument={payloadFixtureDocument(listener)} liveSetBeatId="live_hub" />);

    const setSelect = document.getElementById("listener-filter-set-stage") as HTMLSelectElement;
    await user.selectOptions(setSelect, "set_alpha");
    expect(setSelect).toHaveValue("set_alpha");
  });
});