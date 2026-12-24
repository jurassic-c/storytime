import {
  parseStoryDocument,
  readBeatListeners,
  renameCharacterId,
  renameLocationId,
  renameSetId,
  type StoryDocument,
} from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { renameEntityId } from "./entity-id-rename.js";

function beatListenersDocument(
  when: NonNullable<ReturnType<typeof readBeatListeners>[number]["when"]>,
): StoryDocument {
  return parseStoryDocument({
    formatVersion: 1,
    id: "story_bl_rename",
    title: "Beat listeners rename",
    version: "1.0.0",
    entry: { actId: "act_1", sceneId: "scene_1", beatId: "move" },
    acts: [{ id: "act_1", name: "Act" }],
    scenes: [
      {
        id: "scene_1",
        name: "Scene",
        entryBeatId: "move",
        attachedSetIds: [],
        attachedCharacterIds: [],
        sceneRules: [],
      },
    ],
    beats: [
      {
        id: "move",
        sceneId: "scene_1",
        kind: "moveCharacter",
        body: { steps: [] },
        beatListeners: [
          {
            id: "bl_1",
            on: "characterEnteredSet",
            when,
            graph: { nodes: [{ id: "n_evt", type: "event" }], edges: [] },
          },
        ],
      },
    ],
    edges: { actScene: [], sceneBeat: [], beat: [] },
    libraries: {
      characters: [{ id: "char_old", name: "Hero", attributeValues: {} }],
      attributes: [],
      objects: [],
      plotElements: [],
      locations: [],
      flags: [],
      assets: [],
      sets: [],
    },
    randomEncounterAllowances: [],
  });
}

describe("beatListeners `when` filters follow id renames", () => {
  it("rewrites when.beatId on beat rename", () => {
    const renamed = renameEntityId(
      beatListenersDocument({ beatId: "move" }),
      "beat",
      "move",
      "move_new",
    );
    expect(readBeatListeners(renamed.beats[0]!)[0]?.when).toEqual({ beatId: "move_new" });
  });

  it("rewrites when.characterId on character rename", () => {
    const renamed = renameCharacterId(
      beatListenersDocument({ characterId: "char_old", setId: "set_a" }),
      "char_old",
      "char_new",
    );
    expect(readBeatListeners(renamed.beats[0]!)[0]?.when?.characterId).toBe("char_new");
  });

  it("rewrites when.setId on set rename", () => {
    const doc = beatListenersDocument({ setId: "harbor_pier" });
    const withSet = {
      ...doc,
      libraries: {
        ...doc.libraries,
        sets: [{ id: "harbor_pier", name: "Harbor" }],
      },
    };
    const renamed = renameSetId(withSet as StoryDocument, "harbor_pier", "dock_yard");
    expect(readBeatListeners(renamed.beats[0]!)[0]?.when).toEqual({ setId: "dock_yard" });
  });

  it("rewrites when.locationId on location rename within its set", () => {
    const doc = beatListenersDocument({ setId: "harbor_pier", locationId: "pier_rail" });
    const withSet = {
      ...doc,
      libraries: {
        ...doc.libraries,
        sets: [
          {
            id: "harbor_pier",
            name: "Harbor",
            locations: [{ id: "pier_rail", name: "Rail" }],
          },
        ],
      },
    };
    const renamed = renameLocationId(withSet, "harbor_pier", "pier_rail", "pier_north");
    expect(readBeatListeners(renamed.beats[0]!)[0]?.when).toEqual({
      setId: "harbor_pier",
      locationId: "pier_north",
    });
  });
});