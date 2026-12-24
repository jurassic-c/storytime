import { parseStoryDocument, storyDocumentSchema } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { createMinimalStoryDocument } from "./minimal-story-graph-factory.js";

describe("story-document act-scene layout", () => {
  it("round-trips entryBeatId, seeded beats, actScene edges, and layout hints", () => {
    const base = createMinimalStoryDocument({ storyId: "story-act" });
    const scene2Id = "story-act_scene_2";
    const beat2Id = "story-act_beat_2";
    const document = parseStoryDocument({
      ...base,
      scenes: [
        ...base.scenes,
        {
          id: scene2Id,
          name: "Scene 2",
          entryBeatId: beat2Id,
        },
      ],
      beats: [
        ...base.beats,
        {
          id: beat2Id,
          sceneId: scene2Id,
          kind: "narration",
          title: "Entry beat — Scene 2",
          body: { text: "" },
        },
      ],
      clientHints: {
        editor: {
          layout: {
            actScene: {
              [base.acts[0]!.id]: { x: 60, y: 180 },
              [scene2Id]: { x: 280, y: 320 },
            },
          },
        },
      },
    });

    const roundTrip = storyDocumentSchema.parse(JSON.parse(JSON.stringify(document)));

    expect(roundTrip.scenes.find((s) => s.id === scene2Id)?.entryBeatId).toBe(beat2Id);
    expect(roundTrip.beats.find((b) => b.id === beat2Id)).toMatchObject({
      sceneId: scene2Id,
      kind: "narration",
    });
    expect(roundTrip.edges.actScene).toHaveLength(1);
    expect(roundTrip.edges.actScene[0]?.toSceneId).toBe(base.entry.sceneId);
    const layout = (roundTrip.clientHints as { editor?: { layout?: { actScene?: Record<string, { x: number; y: number }> } } })
      ?.editor?.layout?.actScene;
    expect(layout?.[scene2Id]).toEqual({ x: 280, y: 320 });
  });
});