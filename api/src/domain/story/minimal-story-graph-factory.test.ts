import { storyDocumentSchema } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { storyValidationService } from "./story-validation-service.js";
import { isStoryPlayReady } from "./story-play-ready.js";
import {
  createMinimalStoryDocument,
  DEFAULT_NEW_STORY_SET_NAME,
  isMinimalStoryLiveSetConverted,
  structuralEntityId,
  withDefaultSetOnAllScenes,
} from "./minimal-story-graph-factory.js";

describe("MinimalStoryGraphFactory", () => {
  it("creates one act, one scene, one narration entry beat with aligned entry and empty beat edges", () => {
    const document = createMinimalStoryDocument({ storyId: "story-abc" });

    expect(storyDocumentSchema.parse(document)).toEqual(document);
    expect(document.acts).toHaveLength(1);
    expect(document.scenes).toHaveLength(1);
    expect(document.beats).toHaveLength(1);
    expect(document.beats[0]?.kind).toBe("narration");
    expect(document.edges.beat).toEqual([]);
    expect(document.edges.actScene).toHaveLength(1);
    expect(document.edges.sceneBeat).toHaveLength(1);
    expect(document.entry).toEqual({
      actId: document.acts[0]?.id,
      sceneId: document.scenes[0]?.id,
      beatId: document.beats[0]?.id,
    });
    expect(document.scenes[0]?.entryBeatId).toBe(document.beats[0]?.id);
    expect(document.title).toBe("Untitled story");
    expect(document.version).toBe("1.0.0");
    expect(document.authoringMeta?.liveSetBeatsMigration?.status).toBe("complete");
    expect(isMinimalStoryLiveSetConverted(document)).toBe(true);
  });

  it("bare factory document is not play-ready without scene set assignment", () => {
    const document = createMinimalStoryDocument({ storyId: "story-bare" });
    expect(document.scenes[0]?.attachedSetIds).toEqual([]);
    const validation = storyValidationService.validate(document);
    expect(validation.errors.some((issue) => issue.code === "SCENE_NO_ATTACHED_SETS")).toBe(
      true,
    );
    expect(isStoryPlayReady(validation)).toBe(false);
  });

  it("withDefaultSetOnAllScenes adds New set and attaches it on every scene", () => {
    const base = createMinimalStoryDocument({ storyId: "story-abc" });
    const document = withDefaultSetOnAllScenes(base);
    const setId = structuralEntityId("story-abc", "set_1");

    expect(document.libraries.sets).toHaveLength(1);
    expect(document.libraries.sets[0]).toMatchObject({
      id: setId,
      name: DEFAULT_NEW_STORY_SET_NAME,
    });
    for (const scene of document.scenes) {
      expect(scene.attachedSetIds).toEqual([setId]);
      expect(scene.activeSetId).toBe(setId);
    }
  });
});