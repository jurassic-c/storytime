import { parseStoryDocument, type StoryDocument } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { createMinimalStoryDocument } from "./minimal-story-graph-factory.js";
import { isStoryPlayReady } from "./story-play-ready.js";
import { storyValidationService } from "./story-validation-service.js";

function e2eCutFixture(storyId: string): StoryDocument {
  const base = createMinimalStoryDocument({ storyId });
  const sceneId = base.entry.sceneId;
  const entryBeatId = base.entry.beatId;
  const cutBeatId = `${storyId}_cut`;
  const afterCutBeatId = `${storyId}_after_cut`;

  return parseStoryDocument({
    ...base,
    libraries: {
      ...base.libraries,
      sets: [
        {
          id: "diner_lobby",
          name: "Diner lobby",
          locations: [{ id: "counter_stool", name: "Counter stool" }],
        },
        {
          id: "booth_closeup",
          name: "Booth close-up",
          locations: [{ id: "booth_seat", name: "Booth seat" }],
        },
      ],
      characters: [{ id: "alice", name: "Alice" }],
    },
    scenes: [
      {
        ...base.scenes[0],
        attachedSetIds: ["diner_lobby", "booth_closeup"],
        activeSetId: "diner_lobby",
        attachedCharacterIds: ["alice"],
        characterSetPlayStart: {
          alice: {
            diner_lobby: { present: true, locationId: "counter_stool" },
            booth_closeup: { present: true, locationId: "booth_seat" },
          },
        },
      },
    ],
    beats: [
      ...base.beats.map((beat) =>
        beat.id === entryBeatId
          ? {
              ...beat,
              // Converted form of the legacy Continue + followEdge reaction (BR-24 edge).
              body: { text: "Opening", showContinue: true },
            }
          : beat,
      ),
      {
        id: cutBeatId,
        sceneId,
        kind: "changeActiveSet",
        title: "Change active set beat",
        body: {
          setId: "booth_closeup",
          characterLocationOverrides: { alice: null },
        },
      },
      {
        id: afterCutBeatId,
        sceneId,
        kind: "narration",
        title: "After cut",
        body: { text: "After the cut." },
        identity: { idOverride: false },
      },
    ],
    edges: {
      ...base.edges,
      beat: [
        ...base.edges.beat,
        { id: `${storyId}_edge_entry_cut`, fromBeatId: entryBeatId, toBeatId: cutBeatId },
        { id: `${storyId}_edge_cut_after`, fromBeatId: cutBeatId, toBeatId: afterCutBeatId },
      ],
    },
  });
}

describe("e2e cut fixture play-ready", () => {
  it("has no validation errors blocking play", () => {
    const document = e2eCutFixture("story_e2e_cut");
    const validation = storyValidationService.validate(document);
    expect(validation.errors).toEqual([]);
    expect(isStoryPlayReady(validation)).toBe(true);
  });
});