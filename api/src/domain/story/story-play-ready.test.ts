import { describe, expect, it } from "vitest";

import {
  createMinimalStoryDocument,
  satisfySetPlayReadyForAllScenes,
} from "./minimal-story-graph-factory.js";
import { isStoryPlayReady } from "./story-play-ready.js";
import { storyValidationService } from "./story-validation-service.js";

describe("isStoryPlayReady", () => {
  it("is true when validation has no errors", () => {
    expect(isStoryPlayReady({ errors: [], warnings: [] })).toBe(true);
  });

  it("is false when validation has errors", () => {
    expect(
      isStoryPlayReady({
        errors: [{ code: "ATTRIBUTE_VALUE_TYPE_MISMATCH", message: "bad", path: "scenes.0" }],
        warnings: [],
      }),
    ).toBe(false);
  });

  it("is false when set assignment validation emits errors", () => {
    const document = createMinimalStoryDocument({ storyId: "story-set-play" });
    const validation = storyValidationService.validate(document);
    expect(validation.errors.some((issue) => issue.code === "SCENE_NO_ATTACHED_SETS")).toBe(
      true,
    );
    expect(isStoryPlayReady(validation)).toBe(false);
  });

  it("is not blocked solely for zero scene character attachments when sets are valid", () => {
    const document = satisfySetPlayReadyForAllScenes(
      createMinimalStoryDocument({ storyId: "story-char-play" }),
    );
    const validation = storyValidationService.validate(document);
    expect(
      validation.errors.some((issue) => issue.code === "SCENE_UNKNOWN_CHARACTER_ID"),
    ).toBe(false);
    expect(validation.errors.some((issue) => issue.code === "SCENE_NO_ATTACHED_CHARACTERS")).toBe(
      false,
    );
    expect(isStoryPlayReady(validation)).toBe(true);
  });

  it("is false when a scene has an orphan character attachment", () => {
    const base = satisfySetPlayReadyForAllScenes(
      createMinimalStoryDocument({ storyId: "story-char-orphan-play" }),
    );
    const sceneId = base.entry.sceneId;
    const document = {
      ...base,
      scenes: base.scenes.map((scene) =>
        scene.id === sceneId
          ? { ...scene, attachedCharacterIds: ["missing_hero"] }
          : scene,
      ),
    };
    const validation = storyValidationService.validate(document);
    expect(
      validation.errors.some((issue) => issue.code === "SCENE_UNKNOWN_CHARACTER_ID"),
    ).toBe(true);
    expect(isStoryPlayReady(validation)).toBe(false);
  });

  it("is true when only warnings are present", () => {
    expect(
      isStoryPlayReady({
        errors: [],
        warnings: [{ code: "LEGACY_LIBRARY_ATTRIBUTES", message: "legacy", path: "libraries" }],
      }),
    ).toBe(true);
  });

  it("is false when merge default set disagreement warning is present", () => {
    expect(
      isStoryPlayReady({
        errors: [],
        warnings: [
          {
            code: "MERGE_DEFAULT_SET_DISAGREEMENT",
            message: "branches disagree",
            beatId: "beat_merge",
          },
        ],
      }),
    ).toBe(false);
  });

  it("is false when migration status is needs_author even if validation is clean", () => {
    expect(
      isStoryPlayReady(
        { errors: [], warnings: [] },
        {
          authoringMeta: {
            liveSetBeatsMigration: {
              convertedAt: "2026-06-15T12:00:00.000Z",
              status: "needs_author",
              summary: {
                moveBeatsCreated: 0,
                timerBeatsCreated: 0,
                liveSetsCreated: 0,
                reactionsMapped: 0,
                skipped: 0,
              },
              leftovers: [],
            },
          },
        },
      ),
    ).toBe(false);
  });

  it("is false when default set path enum cap warning is present", () => {
    expect(
      isStoryPlayReady({
        errors: [],
        warnings: [
          {
            code: "DEFAULT_SET_PATH_ENUM_CAP_EXCEEDED",
            message: "too many branches",
            beatId: "beat_merge",
          },
        ],
      }),
    ).toBe(false);
  });
});