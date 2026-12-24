import type { StoryEffect } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { createTestMinimalStoryDocument } from "./story-document-types.js";
import { addBeat, setBeatOnEnterEffects } from "./story-graph-mutations.js";

describe("setBeatOnEnterEffects", () => {
  it("stores onEnter effects on the beat and omits the field when cleared", () => {
    const sceneId = "story-1_scene_1";
    let document = addBeat(createTestMinimalStoryDocument(), sceneId, "narration", {
      beatId: "narr-2",
      createId: () => "narr-2",
    });

    const effects: StoryEffect[] = [
      { op: "increment", key: "scenes.story-1_scene_1.visit_count", delta: 1 },
    ];
    document = setBeatOnEnterEffects(document, "narr-2", effects);

    const beat = document.beats.find((item) => item.id === "narr-2");
    expect(beat).toMatchObject({
      onEnter: effects,
    });

    document = setBeatOnEnterEffects(document, "narr-2", []);
    const cleared = document.beats.find((item) => item.id === "narr-2");
    expect(cleared).toBeDefined();
    expect("onEnter" in (cleared as object)).toBe(false);
  });

  it("updates onEnter without changing other beats", () => {
    const sceneId = "story-1_scene_1";
    let document = addBeat(createTestMinimalStoryDocument(), sceneId, "choice", {
      beatId: "choice-1",
      createId: () => "choice-1",
    });
    const entryId = document.entry.beatId;
    const entryBefore = document.beats.find((beat) => beat.id === entryId);

    document = setBeatOnEnterEffects(document, "choice-1", [
      { op: "toggle", key: "scenes.story-1_scene_1.lights_on" },
    ]);

    expect(document.beats.find((beat) => beat.id === "choice-1")?.onEnter).toEqual([
      { op: "toggle", key: "scenes.story-1_scene_1.lights_on" },
    ]);
    expect(document.beats.find((beat) => beat.id === entryId)).toEqual(entryBefore);
  });
});