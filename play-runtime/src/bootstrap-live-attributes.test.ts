import type { StoryDocument } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { bootstrapLiveAttributes } from "./bootstrap-live-attributes.js";

describe("bootstrapLiveAttributes", () => {
  it("includes name and id on every scene and omits unset customs", () => {
    const document = {
      formatVersion: 1,
      id: "story_1",
      title: "Moonlit",
      version: "1.0.0",
      entry: { actId: "act_1", sceneId: "scene_a", beatId: "beat_1" },
      acts: [{ id: "act_1", name: "Act One" }],
      scenes: [
        {
          id: "scene_a",
          name: "Watch",
          entryBeatId: "beat_1",
          attributeValues: { tension_level: 3 },
        },
        { id: "scene_b", name: "Alley", entryBeatId: "beat_2" },
      ],
      beats: [
        { id: "beat_1", sceneId: "scene_a", kind: "narration", name: "Entry", body: { text: "Hi" } },
        { id: "beat_2", sceneId: "scene_b", kind: "narration", name: "Other", body: { text: "Hi" } },
      ],
      edges: { actScene: [], sceneBeat: [], beat: [] },
      entityAttributeDefinitions: {
        story: [],
        act: [],
        beat: [],
        character: [],
        scene: [
          {
            machineName: "tension_level",
            label: "Tension level",
            valueType: "integer",
          },
          {
            machineName: "ambient_mood",
            label: "Ambient mood",
            valueType: "string",
          },
        ],
      },
      libraries: {
        characters: [],
        attributes: [{ key: "legacy_row", initial: 99 }],
        objects: [],
        plotElements: [],
        locations: [],
        flags: [],
        assets: [],
      },
      randomEncounterAllowances: [],
    } as StoryDocument;

    const tree = bootstrapLiveAttributes(document);
    expect(tree.scenes.scene_a).toEqual({
      id: "scene_a",
      name: "Watch",
      tension_level: 3,
    });
    expect(tree.scenes.scene_b).toEqual({
      id: "scene_b",
      name: "Alley",
    });
    expect(tree.scenes.scene_b).not.toHaveProperty("ambient_mood");
    expect(tree.story.id).toBe("story_1");
    expect(tree.story.name).toBe("Moonlit");
  });

  it("bootstraps characters map with name and custom fields", () => {
    const document = {
      formatVersion: 1,
      id: "story_3",
      title: "Cast",
      version: "1.0.0",
      entry: { actId: "act_1", sceneId: "scene_a", beatId: "beat_1" },
      acts: [{ id: "act_1", name: "Act" }],
      scenes: [{ id: "scene_a", name: "S", entryBeatId: "beat_1" }],
      beats: [
        { id: "beat_1", sceneId: "scene_a", kind: "narration", name: "B", body: { text: "x" } },
      ],
      edges: { actScene: [], sceneBeat: [], beat: [] },
      entityAttributeDefinitions: {
        story: [],
        act: [],
        beat: [],
        character: [
          { machineName: "resolve", label: "Resolve", valueType: "integer" },
        ],
        scene: [],
      },
      libraries: {
        characters: [
          {
            id: "alice",
            name: "Alice",
            attributeValues: { resolve: 3 },
          },
        ],
        attributes: [],
        objects: [],
        plotElements: [],
        locations: [],
        sets: [],
        flags: [],
        assets: [],
      },
      randomEncounterAllowances: [],
    } as StoryDocument;

    const tree = bootstrapLiveAttributes(document);
    expect(tree.characters.alice).toEqual({
      id: "alice",
      name: "Alice",
      resolve: 3,
    });
  });

  it("includes false and zero custom values when keys are present", () => {
    const document = {
      formatVersion: 1,
      id: "story_2",
      title: "T",
      version: "1.0.0",
      entry: { actId: "act_1", sceneId: "scene_a", beatId: "beat_1" },
      acts: [{ id: "act_1", name: "Act" }],
      scenes: [
        {
          id: "scene_a",
          name: "S",
          entryBeatId: "beat_1",
          attributeValues: { visited: false, score: 0 },
        },
      ],
      beats: [
        { id: "beat_1", sceneId: "scene_a", kind: "narration", name: "B", body: { text: "x" } },
      ],
      edges: { actScene: [], sceneBeat: [], beat: [] },
      entityAttributeDefinitions: {
        story: [],
        act: [],
        beat: [],
        character: [],
        scene: [
          { machineName: "visited", label: "Visited", valueType: "boolean" },
          { machineName: "score", label: "Score", valueType: "integer" },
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
    } as StoryDocument;

    const tree = bootstrapLiveAttributes(document);
    expect(tree.scenes.scene_a.visited).toBe(false);
    expect(tree.scenes.scene_a.score).toBe(0);
  });

  it("bootstraps locations from nested sets with custom attribute values", () => {
    const document = {
      formatVersion: 1,
      id: "story_loc",
      title: "Loc",
      version: "1.0.0",
      entry: { actId: "act_1", sceneId: "scene_a", beatId: "beat_1" },
      acts: [{ id: "act_1", name: "Act" }],
      scenes: [{ id: "scene_a", name: "S", entryBeatId: "beat_1" }],
      beats: [
        { id: "beat_1", sceneId: "scene_a", kind: "narration", name: "B", body: { text: "x" } },
      ],
      edges: { actScene: [], sceneBeat: [], beat: [] },
      entityAttributeDefinitions: {
        story: [],
        act: [],
        scene: [],
        beat: [],
        character: [],
        location: [{ machineName: "visits", label: "Visits", valueType: "integer" }],
      },
      libraries: {
        characters: [],
        attributes: [],
        objects: [],
        plotElements: [],
        flags: [],
        assets: [],
        sets: [
          {
            id: "harbor",
            name: "Harbor",
            locations: [
              {
                id: "loc_cellar",
                name: "Cellar",
                attributeValues: { visits: 1 },
              },
            ],
          },
        ],
      },
      randomEncounterAllowances: [],
    } as StoryDocument;

    const tree = bootstrapLiveAttributes(document);
    expect(tree.locations.loc_cellar).toEqual({
      id: "loc_cellar",
      name: "Cellar",
      visits: 1,
    });
  });
});