import { readLiveSetBody, type LiveSetListener } from "@storytime/schema";
import { render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import { setupUser } from "@/test/setup-user";

import { LiveSetHearableCatalogPanel } from "./event-catalog-panel.js";

function liveSetDocument(): StoryGraphDocument {
  const sceneId = "scene";
  const liveHubId = "live_hub";
  const narrationId = "narration_a";
  return {
    formatVersion: 1,
    id: "story-hearable",
    title: "Hearable",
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
        id: narrationId,
        sceneId,
        kind: "narration",
        title: "Opening",
        body: { text: "Hi" },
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

function HearableHarness({
  initialDocument,
  liveSetBeatId,
}: {
  initialDocument: StoryGraphDocument;
  liveSetBeatId: string;
}) {
  const [document, setDocument] = useState(initialDocument);
  const [lastListener, setLastListener] = useState<LiveSetListener | null>(null);

  return (
    <div>
      <LiveSetHearableCatalogPanel
        host="liveSet"
        document={document}
        liveSetBeatId={liveSetBeatId}
        onDocumentChange={(next) => {
          setDocument(next);
          const beat = next.beats.find((item) => item.id === liveSetBeatId);
          const listeners = beat ? readLiveSetBody(beat).listeners : [];
          setLastListener(listeners.at(-1) ?? null);
        }}
      />
      {lastListener ? (
        <p data-testid="last-listener-on">{lastListener.on}</p>
      ) : null}
      {lastListener?.when?.beatId ? (
        <p data-testid="last-listener-beat">{lastListener.when.beatId}</p>
      ) : null}
    </div>
  );
}

describe("LiveSetHearableCatalogPanel", () => {
  it("renders the six hearable events and notes scene starts is excluded", () => {
    render(
      <LiveSetHearableCatalogPanel
        host="liveSet"
        document={liveSetDocument()}
        liveSetBeatId="live_hub"
        onDocumentChange={() => undefined}
      />,
    );

    expect(screen.getByText(/scene starts is not in this list/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /add listener for character enters location/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /add listener for timer finished/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /add listener for beat enters/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /add listener for beat ends/i })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /add listener for/i })).toHaveLength(6);
  });

  it("adds a listener with timer.completed prefilled when Timer finished is clicked", async () => {
    const user = setupUser();
    render(<HearableHarness initialDocument={liveSetDocument()} liveSetBeatId="live_hub" />);

    await user.click(
      screen.getByRole("button", { name: /add listener for timer finished/i }),
    );

    expect(screen.getByTestId("last-listener-on")).toHaveTextContent("timer.completed");
  });

  it("expands beat picker and creates beat.entered with selected beat", async () => {
    const user = setupUser();
    render(<HearableHarness initialDocument={liveSetDocument()} liveSetBeatId="live_hub" />);

    await user.click(screen.getByRole("button", { name: /add listener for beat enters/i }));

    expect(
      screen.getByRole("listbox", { name: /beat enters — pick a beat/i }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("option", { name: /opening/i }));

    expect(screen.getByTestId("last-listener-on")).toHaveTextContent("beat.entered");
    expect(screen.getByTestId("last-listener-beat")).toHaveTextContent("narration_a");
  });
});