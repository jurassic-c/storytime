import { parseStoryDocument } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { sceneDisplayName } from "./entity-display-name.js";
import { createMinimalStoryDocument, satisfySetPlayReadyForAllScenes } from "./minimal-story-graph-factory.js";
import { validateSceneCharacterAssignments } from "./character-assignment-validation.js";

describe("validateSceneCharacterAssignments", () => {
  it("emits no issue when scene attachments are empty", () => {
    const base = satisfySetPlayReadyForAllScenes(
      createMinimalStoryDocument({ storyId: "story-char-empty-attach" }),
    );
    const document = parseStoryDocument(base);

    const issues = validateSceneCharacterAssignments(document);
    expect(issues).toEqual([]);
  });

  it("emits SCENE_UNKNOWN_CHARACTER_ID per scene with sceneId when attachment is missing from library", () => {
    const base = satisfySetPlayReadyForAllScenes(
      createMinimalStoryDocument({ storyId: "story_char_orphan" }),
    );
    const sceneId = base.entry.sceneId;
    const document = parseStoryDocument({
      ...base,
      libraries: {
        ...base.libraries,
        characters: [{ id: "alice", name: "Alice", identity: { idOverride: false } }],
      },
      scenes: base.scenes.map((scene) =>
        scene.id === sceneId
          ? {
              ...scene,
              attachedCharacterIds: ["alice", "missing_hero"],
            }
          : scene,
      ),
    });
    const scene = document.scenes.find((item) => item.id === sceneId)!;

    expect(validateSceneCharacterAssignments(document)).toEqual([
      {
        code: "SCENE_UNKNOWN_CHARACTER_ID",
        message: `${sceneDisplayName(scene)} — attached character missing_hero is missing from the story library`,
        path: `scenes/${scene.id}/attachedCharacterIds`,
        sceneId: scene.id,
      },
    ]);
  });

  it("emits SCENE_UNKNOWN_CHARACTER_ID for each scene that has orphan attachments", () => {
    const base = satisfySetPlayReadyForAllScenes(
      createMinimalStoryDocument({ storyId: "story_char_orphan_multi" }),
    );
    const sceneOneId = base.entry.sceneId;
    const sceneTwoId = `${base.id}_scene_2`;
    const document = parseStoryDocument({
      ...base,
      scenes: [
        ...base.scenes.map((scene) =>
          scene.id === sceneOneId
            ? { ...scene, attachedCharacterIds: ["ghost"] }
            : scene,
        ),
        {
          id: sceneTwoId,
          name: "Scene 2",
          title: "Scene 2",
          entryBeatId: `${base.id}_beat_2`,
          attachedCharacterIds: ["also_missing"],
        },
      ],
      libraries: {
        ...base.libraries,
        characters: [],
      },
    });
    const sceneOne = document.scenes.find((item) => item.id === sceneOneId)!;
    const sceneTwo = document.scenes.find((item) => item.id === sceneTwoId)!;

    const issues = validateSceneCharacterAssignments(document);
    expect(issues).toEqual(
      expect.arrayContaining([
        {
          code: "SCENE_UNKNOWN_CHARACTER_ID",
          message: `${sceneDisplayName(sceneOne)} — attached character ghost is missing from the story library`,
          path: `scenes/${sceneOne.id}/attachedCharacterIds`,
          sceneId: sceneOne.id,
        },
        {
          code: "SCENE_UNKNOWN_CHARACTER_ID",
          message: `${sceneDisplayName(sceneTwo)} — attached character also_missing is missing from the story library`,
          path: `scenes/${sceneTwo.id}/attachedCharacterIds`,
          sceneId: sceneTwo.id,
        },
      ]),
    );
    expect(issues).toHaveLength(2);
  });
});