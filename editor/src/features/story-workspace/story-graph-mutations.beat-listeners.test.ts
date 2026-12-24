import { readBeatListeners } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import type { StoryGraphDocument } from "./story-document-types.js";
import {
  addBeatListener,
  reorderBeatListeners,
  setBeatListenerApplyEffects,
} from "./story-graph-mutations.js";

function baseDocument(): StoryGraphDocument {
  return {
    formatVersion: 1,
    id: "story_bl_mut",
    title: "Mutations",
    version: "1.0.0",
    entry: { actId: "act", sceneId: "scene", beatId: "move" },
    acts: [{ id: "act", name: "Act", order: 1 }],
    scenes: [{ id: "scene", name: "Scene", entryBeatId: "move", sceneRules: [] }],
    beats: [
      {
        id: "move",
        sceneId: "scene",
        kind: "moveCharacter",
        body: { steps: [] },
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
  } as StoryGraphDocument;
}

describe("beat listener graph mutations", () => {
  it("addBeatListener appends a row on the beat", () => {
    const { document, listenerId } = addBeatListener(baseDocument(), "move", {
      createId: () => "bl_test",
    });
    expect(listenerId).toBe("bl_test");
    expect(readBeatListeners(document.beats[0]!)).toHaveLength(1);
  });

  it("setBeatListenerApplyEffects persists effect rows on the listener graph", () => {
    const { document, listenerId } = addBeatListener(baseDocument(), "move", {
      createId: () => "bl_fx",
    });
    const next = setBeatListenerApplyEffects(document, "move", listenerId, [
      { op: "setFlag", key: "local_fx", value: true },
    ]);
    const listener = readBeatListeners(next.beats[0]!)[0]!;
    expect(listener.graph?.nodes?.some((node) => node.type === "applyEffects")).toBe(true);
  });

  it("reorderBeatListeners changes persisted dispatch order", () => {
    let doc = baseDocument();
    const first = addBeatListener(doc, "move", { createId: () => "bl_a" });
    doc = first.document;
    const second = addBeatListener(doc, "move", { createId: () => "bl_b" });
    doc = reorderBeatListeners(second.document, "move", 0, 1);
    expect(readBeatListeners(doc.beats[0]!).map((row) => row.id)).toEqual(["bl_b", "bl_a"]);
  });
});