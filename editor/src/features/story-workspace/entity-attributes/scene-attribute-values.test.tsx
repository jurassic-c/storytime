import { describe, expect, it } from "vitest";

import { createTestMinimalStoryDocument } from "../story-document-types.js";
import {
  addSceneAttributeDefinition,
  setSceneAttributeValue,
} from "../story-graph-mutations.js";

describe("scene custom attribute values", () => {
  it("omits boolean key when unset and stores false when No is chosen", () => {
    const storyId = "story-bool";
    let document = addSceneAttributeDefinition(createTestMinimalStoryDocument(storyId), {
      machineName: "visited",
      label: "Already visited",
      valueType: "boolean",
    });
    const sceneId = document.scenes[0]!.id;
    expect(document.scenes[0]?.attributeValues).toBeUndefined();

    document = setSceneAttributeValue(document, sceneId, "visited", false);
    expect(document.scenes[0]?.attributeValues?.visited).toBe(false);

    document = setSceneAttributeValue(document, sceneId, "visited", undefined);
    expect(document.scenes[0]?.attributeValues).toBeUndefined();
  });

  it("adds type-wide definition visible to every scene instance", () => {
    const storyId = "story-wide";
    let document = createTestMinimalStoryDocument(storyId);
    document = {
      ...document,
      scenes: [
        ...document.scenes,
        {
          id: `${storyId}_scene_2`,
          name: "Scene 2",
          entryBeatId: `${storyId}_beat_2`,
        },
      ],
      beats: [
        ...document.beats,
        {
          id: `${storyId}_beat_2`,
          sceneId: `${storyId}_scene_2`,
          kind: "narration",
          title: "B2",
        },
      ],
    };

    document = addSceneAttributeDefinition(document, {
      machineName: "tension_level",
      label: "Tension level",
      valueType: "integer",
    });

    const scene2Id = `${storyId}_scene_2`;
    document = setSceneAttributeValue(document, scene2Id, "tension_level", 4);

    expect(document.scenes[1]?.attributeValues?.tension_level).toBe(4);
    expect(document.scenes[0]?.attributeValues).toBeUndefined();
  });
});