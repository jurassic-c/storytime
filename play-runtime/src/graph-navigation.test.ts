import { describe, expect, it } from "vitest";

import { selectAutoAdvanceBeatEdge } from "./graph-navigation.js";

describe("selectAutoAdvanceBeatEdge", () => {
  it("returns the full edge including effects for legacy auto-advance", () => {
    const document = {
      formatVersion: 1,
      id: "story_legacy_edge",
      title: "T",
      version: "1.0.0",
      entry: { actId: "act", sceneId: "scene", beatId: "from" },
      acts: [{ id: "act", name: "A", order: 1 }],
      scenes: [{ id: "scene", name: "S", entryBeatId: "from" }],
      beats: [
        { id: "from", sceneId: "scene", kind: "timer", title: "T", body: { durationMs: 1 } },
        { id: "to", sceneId: "scene", kind: "narration", title: "N", body: { text: "" } },
      ],
      edges: {
        actScene: [],
        sceneBeat: [],
        beat: [
          {
            id: "edge_1",
            fromBeatId: "from",
            toBeatId: "to",
            effects: [{ op: "setFlag", key: "legacy_fx", value: true }],
          },
        ],
      },
      libraries: {
        characters: [],
        sets: [],
        attributes: [],
        objects: [],
        plotElements: [],
        locations: [],
        flags: [],
        assets: [],
      },
      randomEncounterAllowances: [],
    };
    const edge = selectAutoAdvanceBeatEdge(document, "from", "scene");
    expect(edge?.effects).toEqual([{ op: "setFlag", key: "legacy_fx", value: true }]);
    expect(edge?.toBeatId).toBe("to");
  });
});