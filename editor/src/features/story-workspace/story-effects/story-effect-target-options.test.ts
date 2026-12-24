import { describe, expect, it } from "vitest";

import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";

import {
  allAttributeTargetOptions,
  numericEffectTargets,
} from "./story-effect-target-options.js";

function documentWithLocation(): StoryGraphDocument {
  return {
    formatVersion: 1,
    id: "story_loc_cascade",
    title: "Loc cascade",
    version: "1.0.0",
    entry: { actId: "act", sceneId: "scene", beatId: "beat" },
    entityAttributeDefinitions: {
      story: [],
      act: [],
      scene: [],
      beat: [],
      character: [],
      location: [{ machineName: "visits", label: "Visits", valueType: "integer" }],
    },
    acts: [{ id: "act", title: "Act", order: 1 }],
    scenes: [{ id: "scene", name: "Scene", title: "Scene", entryBeatId: "beat" }],
    beats: [],
    edges: { actScene: [], sceneBeat: [], beat: [] },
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
  };
}

describe("story effect attribute cascade", () => {
  it("includes location-scoped targets for set attributes and relative ops", () => {
    const document = documentWithLocation();
    const options = allAttributeTargetOptions(document);
    expect(options).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "location:loc_cellar:visits",
          key: "locations.loc_cellar.visits",
        }),
      ]),
    );

    const numeric = numericEffectTargets(document);
    expect(numeric.map((item) => item.key)).toContain("locations.loc_cellar.visits");
  });
});