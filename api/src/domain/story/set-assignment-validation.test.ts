import { parseStoryDocument } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { sceneDisplayName } from "./entity-display-name.js";
import { createMinimalStoryDocument } from "./minimal-story-graph-factory.js";
import { validateSceneSetAssignments } from "./set-assignment-validation.js";

describe("validateSceneSetAssignments", () => {
  it("emits SCENE_NO_ATTACHED_SETS for scenes with empty attachments", () => {
    const base = createMinimalStoryDocument({ storyId: "story_no_sets" });
    const document = parseStoryDocument(base);
    const scene = document.scenes[0]!;

    const issues = validateSceneSetAssignments(document);

    expect(issues).toEqual([
      {
        code: "SCENE_NO_ATTACHED_SETS",
        message: `${sceneDisplayName(scene)} — add at least one attached set`,
        path: `scenes/${scene.id}/attachedSetIds`,
        sceneId: scene.id,
      },
    ]);
  });

  it("omits SCENE_NO_ATTACHED_SETS when the scene has attachments", () => {
    const base = createMinimalStoryDocument({ storyId: "story_with_sets" });
    const sceneId = base.entry.sceneId;
    const document = parseStoryDocument({
      ...base,
      libraries: {
        ...base.libraries,
        sets: [{ id: "harbor_pier", name: "Harbor pier" }],
      },
      scenes: base.scenes.map((scene) =>
        scene.id === sceneId
          ? { ...scene, attachedSetIds: ["harbor_pier"], activeSetId: "harbor_pier" }
          : scene,
      ),
    });

    expect(validateSceneSetAssignments(document)).toEqual([]);
  });

  it("emits SCENE_NO_ACTIVE_SET when attachments exist but active is missing", () => {
    const base = createMinimalStoryDocument({ storyId: "story_no_active" });
    const sceneId = base.entry.sceneId;
    const document = parseStoryDocument({
      ...base,
      libraries: {
        ...base.libraries,
        sets: [{ id: "harbor_pier", name: "Harbor pier" }],
      },
      scenes: base.scenes.map((scene) =>
        scene.id === sceneId
          ? { ...scene, attachedSetIds: ["harbor_pier"], activeSetId: undefined }
          : scene,
      ),
    });
    const scene = document.scenes.find((item) => item.id === sceneId)!;

    expect(validateSceneSetAssignments(document)).toEqual([
      {
        code: "SCENE_NO_ACTIVE_SET",
        message: `${sceneDisplayName(scene)} — choose an active set among attachments`,
        path: `scenes/${scene.id}/activeSetId`,
        sceneId: scene.id,
      },
    ]);
  });

  it("emits SCENE_ACTIVE_NOT_ATTACHED when active is not among attachments", () => {
    const base = createMinimalStoryDocument({ storyId: "story_dangling_active" });
    const sceneId = base.entry.sceneId;
    const document = parseStoryDocument({
      ...base,
      libraries: {
        ...base.libraries,
        sets: [
          { id: "harbor_pier", name: "Harbor pier" },
          { id: "foggy_warehouse", name: "Foggy warehouse" },
        ],
      },
      scenes: base.scenes.map((scene) =>
        scene.id === sceneId
          ? {
              ...scene,
              attachedSetIds: ["harbor_pier"],
              activeSetId: "foggy_warehouse",
            }
          : scene,
      ),
    });
    const scene = document.scenes.find((item) => item.id === sceneId)!;

    expect(validateSceneSetAssignments(document)).toEqual([
      {
        code: "SCENE_ACTIVE_NOT_ATTACHED",
        message: `${sceneDisplayName(scene)} — active set must be one of the attached sets`,
        path: `scenes/${scene.id}/activeSetId`,
        sceneId: scene.id,
      },
    ]);
  });

  it("emits SCENE_UNKNOWN_SET_ID when an attached id is missing from the library", () => {
    const base = createMinimalStoryDocument({ storyId: "story_unknown_attach" });
    const sceneId = base.entry.sceneId;
    const document = parseStoryDocument({
      ...base,
      libraries: {
        ...base.libraries,
        sets: [{ id: "harbor_pier", name: "Harbor pier" }],
      },
      scenes: base.scenes.map((scene) =>
        scene.id === sceneId
          ? {
              ...scene,
              attachedSetIds: ["harbor_pier", "missing_pier"],
              activeSetId: "harbor_pier",
            }
          : scene,
      ),
    });
    const scene = document.scenes.find((item) => item.id === sceneId)!;

    expect(validateSceneSetAssignments(document)).toEqual([
      {
        code: "SCENE_UNKNOWN_SET_ID",
        message: `${sceneDisplayName(scene)} — attached set missing_pier is missing from the story library`,
        path: `scenes/${scene.id}/attachedSetIds`,
        sceneId: scene.id,
      },
    ]);
  });
});