import {
  defaultEntityAttributeDefinitions,
  effectTargetValueType,
  parseStoryDocument,
  relativeEffectTargetProblem,
} from "@storytime/schema";
import { describe, expect, it } from "vitest";

function documentWithLocationAttribute() {
  return parseStoryDocument({
    formatVersion: 1,
    id: "story_loc_target",
    title: "Loc target",
    version: "1.0.0",
    entry: { actId: "act_1", sceneId: "scene_1", beatId: "beat_1" },
    acts: [{ id: "act_1", name: "Act" }],
    scenes: [{ id: "scene_1", name: "Scene", entryBeatId: "beat_1" }],
    beats: [
      { id: "beat_1", sceneId: "scene_1", kind: "narration", name: "B", body: { text: "x" } },
    ],
    edges: { actScene: [], sceneBeat: [], beat: [] },
    entityAttributeDefinitions: {
      ...defaultEntityAttributeDefinitions(),
      location: [{ machineName: "visits", label: "Visits", valueType: "integer" }],
    },
    libraries: {
      characters: [],
      attributes: [],
      objects: [],
      plotElements: [],
      locations: [],
      flags: [],
      assets: [],
      sets: [
        {
          id: "harbor",
          name: "Harbor",
          locations: [{ id: "loc_cellar", name: "Cellar" }],
        },
      ],
    },
    randomEncounterAllowances: [],
  });
}

describe("effectTargetValueType (location paths)", () => {
  it("returns integer for a known location attribute path", () => {
    const document = documentWithLocationAttribute();
    expect(effectTargetValueType(document, "locations.loc_cellar.visits")).toBe("integer");
    expect(
      relativeEffectTargetProblem(document, {
        op: "increment",
        key: "locations.loc_cellar.visits",
        delta: 1,
      }),
    ).toBeNull();
  });

  it("returns unknown for a location path whose field is not defined", () => {
    const document = documentWithLocationAttribute();
    expect(effectTargetValueType(document, "locations.loc_cellar.missing_attr")).toBe("unknown");
  });
});