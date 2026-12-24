import { parseStoryDocument, type StoryDocument } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { createMinimalStoryDocument } from "./minimal-story-graph-factory.js";
import { storyValidationService } from "./story-validation-service.js";

function documentWithDanglingPlayStartSet(): StoryDocument {
  const base = createMinimalStoryDocument({ storyId: "story_play_start_val" });
  return parseStoryDocument({
    ...base,
    libraries: {
      ...base.libraries,
      sets: [{ id: "diner_lobby", name: "Diner lobby" }],
      characters: [{ id: "alice", name: "Alice" }],
    },
    scenes: [
      {
        ...base.scenes[0],
        attachedSetIds: ["diner_lobby"],
        activeSetId: "diner_lobby",
        attachedCharacterIds: ["alice"],
        characterSetPlayStart: {
          alice: {
            diner_lobby: { present: true },
            booth_closeup: { present: true },
          },
        },
      },
    ],
  });
}

describe("validateCharacterSetPlayStart", () => {
  it("warns when play-start references a set that is not attached", () => {
    const document = documentWithDanglingPlayStartSet();
    const result = storyValidationService.validate(document);

    expect(result.errors).toHaveLength(0);
    expect(result.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "DANGLING_SET_ON_SCENE",
          sceneId: document.entry.sceneId,
          setId: "booth_closeup",
          characterId: "alice",
        }),
      ]),
    );
  });
});