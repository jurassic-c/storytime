import { storyDocumentSchema } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { createMinimalStoryDocument } from "./minimal-story-graph-factory.js";

describe("story-document gates and effects", () => {
  it("round-trips optional gate and effect fields on PUT-shaped documents", () => {
    const base = createMinimalStoryDocument({ storyId: "story-gates" });
    const choiceId = "story-gates_choice";
    const targetId = "story-gates_target";
    const sceneId = base.entry.sceneId;

    const document = storyDocumentSchema.parse({
      ...base,
      libraries: {
        ...base.libraries,
        flags: [{ key: "harbor_open", initial: false }],
      },
      beats: [
        ...base.beats,
        {
          id: choiceId,
          sceneId,
          kind: "choice",
          title: "Fork",
          enterGates: [{ op: "eq", source: "flag", key: "vip_access", value: true }],
          onEnter: [{ op: "setAttribute", key: "visits", value: 1 }],
        },
        {
          id: targetId,
          sceneId,
          kind: "narration",
          title: "Target",
          body: { text: "Done" },
        },
      ],
      edges: {
        ...base.edges,
        beat: [
          {
            id: "edge_gated",
            fromBeatId: choiceId,
            toBeatId: targetId,
            kind: "choice",
            label: "B",
            gates: [{ op: "eq", source: "flag", key: "harbor_open", value: true }],
            effects: [{ op: "setFlag", key: "took_path", value: true }],
          },
        ],
      },
    });

    const roundTrip = storyDocumentSchema.parse(JSON.parse(JSON.stringify(document)));

    const choiceBeat = roundTrip.beats.find((beat) => beat.id === choiceId);
    expect(choiceBeat?.enterGates).toEqual([
      { op: "eq", source: "flag", key: "vip_access", value: true },
    ]);
    expect(choiceBeat?.onEnter).toEqual([{ op: "setAttribute", key: "visits", value: 1 }]);

    const edge = roundTrip.edges.beat.find((item) => item.id === "edge_gated");
    expect(edge?.gates).toEqual([
      { op: "eq", source: "flag", key: "harbor_open", value: true },
    ]);
    expect(edge?.effects).toEqual([{ op: "setFlag", key: "took_path", value: true }]);
  });
});