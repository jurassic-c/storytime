import {
  parseStoryDocument,
  readSceneRules,
  renameCharacterId,
  renameLocationId,
  renameSetId,
  type StoryDocument,
} from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { renameEntityId } from "./entity-id-rename.js";

type When = NonNullable<ReturnType<typeof readSceneRules>[number]["when"]>;

function sceneRulesDocument(when: When): StoryDocument {
  return parseStoryDocument({
    formatVersion: 1,
    id: "story_scene_rules_rename",
    title: "Scene rules rename",
    version: "1.0.0",
    entry: { actId: "act_1", sceneId: "scene_1", beatId: "entry" },
    acts: [{ id: "act_1", name: "Act" }],
    scenes: [
      {
        id: "scene_1",
        name: "Scene",
        entryBeatId: "entry",
        attachedSetIds: ["harbor_pier"],
        sceneRules: [
          {
            id: "rule_1",
            on: "beat.entered",
            when,
            graph: { nodes: [{ id: "n_evt", type: "event" }], edges: [] },
          },
        ],
      },
    ],
    beats: [
      { id: "entry", sceneId: "scene_1", kind: "narration", name: "Entry", body: { text: "x" } },
      { id: "timer_old", sceneId: "scene_1", kind: "timer", name: "Timer", body: {} },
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
      sets: [
        {
          id: "harbor_pier",
          name: "Harbor",
          locations: [{ id: "pier_rail", name: "Rail" }],
        },
      ],
    },
    randomEncounterAllowances: [],
  });
}

function ruleWhen(document: StoryDocument) {
  return readSceneRules(document.scenes[0]!)[0]?.when;
}

describe("sceneRules `when` filters follow id renames", () => {
  it("rewrites when.beatId on beat rename", () => {
    const renamed = renameEntityId(
      sceneRulesDocument({ beatId: "entry" }),
      "beat",
      "entry",
      "entry_new",
    );
    expect(ruleWhen(renamed)).toEqual({ beatId: "entry_new" });
  });

  it("rewrites when.timerBeatId on beat rename", () => {
    const renamed = renameEntityId(
      sceneRulesDocument({ timerBeatId: "timer_old" }),
      "beat",
      "timer_old",
      "timer_new",
    );
    expect(ruleWhen(renamed)).toEqual({ timerBeatId: "timer_new" });
  });

  it("rewrites when.characterId on character rename", () => {
    const renamed = renameCharacterId(
      sceneRulesDocument({ characterId: "char_old" }),
      "char_old",
      "char_new",
    );
    expect(ruleWhen(renamed)).toEqual({ characterId: "char_new" });
  });

  it("rewrites when.setId on set rename", () => {
    const renamed = renameSetId(
      sceneRulesDocument({ setId: "harbor_pier" }),
      "harbor_pier",
      "dock_yard",
    );
    expect(ruleWhen(renamed)).toEqual({ setId: "dock_yard" });
  });

  it("rewrites when.locationId on location rename within its set", () => {
    const renamed = renameLocationId(
      sceneRulesDocument({ setId: "harbor_pier", locationId: "pier_rail" }),
      "harbor_pier",
      "pier_rail",
      "pier_north",
    );
    expect(ruleWhen(renamed)).toEqual({ setId: "harbor_pier", locationId: "pier_north" });
  });

  it("leaves when.locationId alone when it belongs to a different set", () => {
    const renamed = renameLocationId(
      sceneRulesDocument({ setId: "other_set", locationId: "pier_rail" }),
      "harbor_pier",
      "pier_rail",
      "pier_north",
    );
    expect(ruleWhen(renamed)).toEqual({ setId: "other_set", locationId: "pier_rail" });
  });
});
