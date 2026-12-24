import { parseStoryDocument } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { createMinimalStoryDocument } from "./minimal-story-graph-factory.js";
import { validateBeatEntityIds } from "./entity-beat-id-validation.js";

describe("validateBeatEntityIds", () => {
  it("reports DUPLICATE_ENTITY_ID for duplicate beat ids", () => {
    const base = createMinimalStoryDocument({ storyId: "story_dup_beats" });
    const entryBeatId = base.entry.beatId;
    const duplicate = parseStoryDocument({
      ...base,
      beats: [
        ...base.beats,
        {
          id: entryBeatId,
          sceneId: base.entry.sceneId,
          kind: "narration",
          name: "Clone",
          body: { text: "" },
        },
      ],
    });

    expect(validateBeatEntityIds(duplicate)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "DUPLICATE_ENTITY_ID" }),
      ]),
    );
  });

  it("reports INVALID_ENTITY_ID for non-snake_case beat ids", () => {
    const base = createMinimalStoryDocument({ storyId: "story_bad_beat_id" });
    const bad = parseStoryDocument({
      ...base,
      beats: base.beats.map((beat) =>
        beat.id === base.entry.beatId ? { ...beat, id: "Bad-Beat" } : beat,
      ),
      entry: { ...base.entry, beatId: "Bad-Beat" },
    });

    expect(validateBeatEntityIds(bad)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "INVALID_ENTITY_ID" }),
      ]),
    );
  });
});