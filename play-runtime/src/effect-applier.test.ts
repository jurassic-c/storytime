import type { StoryDocument, StoryEffect } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { resolveAttributePath } from "./attribute-path-resolver.js";
import { applyEffects } from "./effect-applier.js";
import { bootstrapLiveState } from "./live-state-bootstrap.js";

describe("effect-applier", () => {
  it("applies setFlag, setAttribute on dot paths, and addObject", () => {
    const document = {
      formatVersion: 1,
      id: "story_fx",
      title: "Fx",
      version: "1.0.0",
      entry: { actId: "act_1", sceneId: "scene_1", beatId: "beat_1" },
      acts: [{ id: "act_1", name: "Act" }],
      scenes: [
        {
          id: "scene_1",
          name: "Scene",
          entryBeatId: "beat_1",
          attributeValues: { courage: 1 },
        },
      ],
      beats: [
        { id: "beat_1", sceneId: "scene_1", kind: "narration", name: "B", body: { text: "x" } },
      ],
      edges: { actScene: [], sceneBeat: [], beat: [] },
      entityAttributeDefinitions: {
        story: [],
        act: [],
        scene: [{ machineName: "courage", label: "Courage", valueType: "integer" }],
        beat: [],
        character: [],
      },
      libraries: {
        characters: [],
        attributes: [],
        objects: [],
        plotElements: [],
        locations: [],
        flags: [{ key: "harbor_open", initial: false }],
        assets: [],
      },
      randomEncounterAllowances: [],
    } as StoryDocument;

    const liveState = bootstrapLiveState(document);

    const effects: StoryEffect[] = [
      { op: "setFlag", key: "harbor_open", value: true },
      { op: "setAttribute", key: "scenes.scene_1.courage", value: 4 },
      { op: "addObject", objectId: "obj_lantern" },
      { op: "addObject", objectId: "obj_lantern", quantity: 2 },
    ];

    applyEffects(effects, liveState);

    expect(liveState.flags.get("harbor_open")).toBe(true);
    expect(resolveAttributePath(liveState.attributes, "scenes.scene_1.courage")).toBe(4);
    expect(liveState.inventory.get("obj_lantern")).toBe(3);
  });

  it("applies increment and decrement from zero, toggle, and last-write-wins in one list", () => {
    const document = {
      formatVersion: 1,
      id: "story_relative",
      title: "Relative",
      version: "1.0.0",
      entry: { actId: "act_1", sceneId: "scene_1", beatId: "beat_1" },
      acts: [{ id: "act_1", name: "Act" }],
      scenes: [
        {
          id: "scene_1",
          name: "Scene",
          entryBeatId: "beat_1",
          attributeValues: { score: 0, armed: false },
        },
      ],
      beats: [
        { id: "beat_1", sceneId: "scene_1", kind: "narration", name: "B", body: { text: "x" } },
      ],
      edges: { actScene: [], sceneBeat: [], beat: [] },
      entityAttributeDefinitions: {
        story: [],
        act: [],
        scene: [
          { machineName: "score", label: "Score", valueType: "integer" },
          { machineName: "armed", label: "Armed", valueType: "boolean" },
        ],
        beat: [],
        character: [],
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

    const liveState = bootstrapLiveState(document);

    const effects: StoryEffect[] = [
      { op: "increment", key: "scenes.scene_1.score" },
      { op: "increment", key: "unset_flag" },
      { op: "decrement", key: "scenes.scene_1.score", delta: 2 },
      { op: "toggle", key: "scenes.scene_1.armed" },
      { op: "setAttribute", key: "scenes.scene_1.score", value: 9 },
    ];

    applyEffects(effects, liveState);

    expect(resolveAttributePath(liveState.attributes, "scenes.scene_1.score")).toBe(9);
    expect(liveState.flags.get("unset_flag")).toBe(1);
    expect(resolveAttributePath(liveState.attributes, "scenes.scene_1.armed")).toBe(true);
  });

  it("applies setAttribute and increment on locations paths", () => {
    const document = {
      formatVersion: 1,
      id: "story_loc_fx",
      title: "Loc fx",
      version: "1.0.0",
      entry: { actId: "act_1", sceneId: "scene_1", beatId: "beat_1" },
      acts: [{ id: "act_1", name: "Act" }],
      scenes: [{ id: "scene_1", name: "Scene", entryBeatId: "beat_1" }],
      beats: [
        { id: "beat_1", sceneId: "scene_1", kind: "narration", name: "B", body: { text: "x" } },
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
            id: "set_1",
            name: "Set",
            locations: [{ id: "loc_cellar", name: "Cellar", attributeValues: { visits: 0 } }],
          },
        ],
      },
      randomEncounterAllowances: [],
    } as StoryDocument;

    const liveState = bootstrapLiveState(document);

    applyEffects(
      [
        { op: "increment", key: "locations.loc_cellar.visits", delta: 2 },
        { op: "setAttribute", key: "locations.loc_cellar.visits", value: 5 },
      ],
      liveState,
    );

    expect(resolveAttributePath(liveState.attributes, "locations.loc_cellar.visits")).toBe(5);
  });
});