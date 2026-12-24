import { describe, expect, it } from "vitest";

import { buildStoryValidationDocument } from "./story-hypermedia.js";

describe("buildStoryValidationDocument", () => {
  it("passes sceneId on validation errors for hypermedia clients", () => {
    const sceneId = "story-1_scene_2";
    const document = buildStoryValidationDocument("/api", "story-1", {
      errors: [
        {
          code: "SCENE_NO_ATTACHED_SETS",
          message: "Scene 2 — add at least one attached set",
          path: `scenes/${sceneId}/attachedSetIds`,
          sceneId,
        },
      ],
      warnings: [],
    });

    const error = document.properties.errors as Array<Record<string, unknown>>;
    expect(error[0]).toEqual(
      expect.objectContaining({
        code: "SCENE_NO_ATTACHED_SETS",
        sceneId,
      }),
    );
  });

  it("passes sceneId on SCENE_UNKNOWN_CHARACTER_ID validation errors for hypermedia clients", () => {
    const sceneId = "story-1_scene_2";
    const document = buildStoryValidationDocument("/api", "story-1", {
      errors: [
        {
          code: "SCENE_UNKNOWN_CHARACTER_ID",
          message: "Scene 2 — attached character missing_hero is missing from the story library",
          path: `scenes/${sceneId}/attachedCharacterIds`,
          sceneId,
        },
      ],
      warnings: [],
    });

    const error = document.properties.errors as Array<Record<string, unknown>>;
    expect(error[0]).toEqual(
      expect.objectContaining({
        code: "SCENE_UNKNOWN_CHARACTER_ID",
        sceneId,
      }),
    );
  });

  it("passes setId, characterId, and locationId on location validation warnings", () => {
    const document = buildStoryValidationDocument("/api", "story-1", {
      errors: [],
      warnings: [
        {
          code: "SLOT_WITHOUT_PRESENCE",
          message: "Slot without presence",
          sceneId: "story-1_scene_1",
          setId: "diner_lobby",
          characterId: "bob",
          locationId: "booth_seat",
        },
      ],
    });

    const warning = document.properties.warnings as Array<Record<string, unknown>>;
    expect(warning[0]).toEqual(
      expect.objectContaining({
        code: "SLOT_WITHOUT_PRESENCE",
        setId: "diner_lobby",
        characterId: "bob",
        locationId: "booth_seat",
      }),
    );
  });
});