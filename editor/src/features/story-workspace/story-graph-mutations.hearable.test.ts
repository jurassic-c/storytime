import { readLiveSetBody } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import type { StoryGraphDocument } from "./story-document-types.js";
import { addLiveSetListenerFromHearableEvent } from "./story-graph-mutations.js";

function minimalLiveSetDoc(): StoryGraphDocument {
  const sceneId = "scene";
  const liveId = "live_hub";
  return {
    formatVersion: 1,
    id: "story",
    title: "Story",
    version: "1.0.0",
    entry: { actId: "act", sceneId, beatId: liveId },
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
        entryBeatId: liveId,
        identity: { idOverride: false },
      },
    ],
    beats: [
      {
        id: liveId,
        sceneId,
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
  };
}

describe("addLiveSetListenerFromHearableEvent", () => {
  it("prefills characterEnteredSetLocation with empty when filters", () => {
    const { document } = addLiveSetListenerFromHearableEvent(
      minimalLiveSetDoc(),
      "live_hub",
      "characterEnteredSetLocation",
      { createId: () => "listener_1" },
    );
    const beat = document.beats.find((item) => item.id === "live_hub")!;
    const listener = readLiveSetBody(beat).listeners[0];
    expect(listener?.on).toBe("characterEnteredSetLocation");
    expect(listener?.when).toEqual({});
  });

  it("prefills beat.entered when with filter beat id", () => {
    const { document } = addLiveSetListenerFromHearableEvent(
      minimalLiveSetDoc(),
      "live_hub",
      "beat.entered",
      { createId: () => "listener_2", filterBeatId: "other_beat" },
    );
    const listener = readLiveSetBody(document.beats[0]!).listeners[0];
    expect(listener?.when).toEqual({ beatId: "other_beat" });
  });
});