import { defaultEntityAttributeDefinitions, parseStoryDocument } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { collectAttributeReferenceKeys } from "./attribute-reference-index.js";

describe("on-enter walkEffects", () => {
  it("collects path-shaped increment keys from beat onEnter effects", () => {
    const document = parseStoryDocument({
      formatVersion: 1,
      id: "story_ref",
      title: "Ref story",
      version: "1.0.0",
      entry: { actId: "act_1", sceneId: "scene_1", beatId: "beat_1" },
      acts: [{ id: "act_1", name: "Act" }],
      scenes: [
        {
          id: "scene_1",
          name: "Scene",
          entryBeatId: "beat_1",
          attributeValues: { tension_level: 2 },
        },
      ],
      beats: [
        {
          id: "beat_1",
          sceneId: "scene_1",
          kind: "narration",
          name: "Beat",
          body: { text: "Hi" },
          onEnter: [
            { op: "increment", key: "scenes.scene_1.tension_level", delta: 1 },
            { op: "increment", key: "orphan_counter", delta: 1 },
          ],
        },
      ],
      edges: { actScene: [], sceneBeat: [], beat: [] },
      entityAttributeDefinitions: {
        ...defaultEntityAttributeDefinitions(),
        scene: [
          {
            machineName: "tension_level",
            label: "Tension level",
            valueType: "integer",
          },
        ],
      },
      libraries: {
        characters: [],
        attributes: [],
        objects: [],
        plotElements: [],
        locations: [],
        flags: [],
        assets: [],
      },
      randomEncounterAllowances: [],
    });

    const keys = collectAttributeReferenceKeys(document);
    expect(keys).toContain("scenes.scene_1.tension_level");
    expect(keys).not.toContain("orphan_counter");
  });
});