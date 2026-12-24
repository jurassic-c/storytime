import { parseStoryDocument, type StoryDocument } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { createMinimalStoryDocument } from "./minimal-story-graph-factory.js";
import { storyValidationService } from "./story-validation-service.js";

function documentWithPlayStartSlots(): StoryDocument {
  const base = createMinimalStoryDocument({ storyId: "story_play_start_slots_val" });
  return parseStoryDocument({
    ...base,
    libraries: {
      ...base.libraries,
      sets: [
        {
          id: "booth_closeup",
          name: "Booth close-up",
          locations: [{ id: "booth_seat", name: "Booth seat", identity: { idOverride: false } }],
        },
      ],
      characters: [{ id: "alice", name: "Alice" }],
    },
    scenes: [
      {
        ...base.scenes[0],
        attachedSetIds: ["booth_closeup"],
        activeSetId: "booth_closeup",
        attachedCharacterIds: ["alice"],
        characterSetPlayStart: {
          alice: {
            booth_closeup: {
              present: true,
              locationId: "missing_spot",
            },
          },
        },
      },
    ],
  });
}

describe("play-start location slot validation", () => {
  it("warns when locationId is set while present is false", () => {
    const base = createMinimalStoryDocument({ storyId: "slot_without_presence" });
    const document = parseStoryDocument({
      ...base,
      libraries: {
        ...base.libraries,
        sets: [{ id: "booth_closeup", name: "Booth" }],
        characters: [{ id: "alice", name: "Alice" }],
      },
      scenes: [
        {
          ...base.scenes[0],
          attachedSetIds: ["booth_closeup"],
          activeSetId: "booth_closeup",
          attachedCharacterIds: ["alice"],
          characterSetPlayStart: {
            alice: {
              booth_closeup: {
                present: false,
                locationId: "booth_seat",
              },
            },
          },
        },
      ],
    });

    const result = storyValidationService.validate(document);
    expect(result.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "SLOT_WITHOUT_PRESENCE",
          sceneId: document.entry.sceneId,
          characterId: "alice",
          setId: "booth_closeup",
          locationId: "booth_seat",
        }),
      ]),
    );
  });

  it("warns when play-start locationId is missing on the set", () => {
    const document = documentWithPlayStartSlots();
    const result = storyValidationService.validate(document);

    expect(result.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "DANGLING_LOCATION_ON_SET",
          sceneId: document.entry.sceneId,
          characterId: "alice",
          setId: "booth_closeup",
          locationId: "missing_spot",
        }),
      ]),
    );
  });
});