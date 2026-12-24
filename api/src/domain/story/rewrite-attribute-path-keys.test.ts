import {
  parseStoryDocument,
  renameCharacterId,
  renameLocationId,
} from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { renameEntityId } from "./entity-id-rename.js";

function liveSetDocumentWithIncrementKey(
  key: string,
  extraBeats: Array<Record<string, unknown>> = [],
) {
  return parseStoryDocument({
    formatVersion: 1,
    id: "story_rename_fx",
    title: "Rename fx",
    version: "1.0.0",
    entry: { actId: "act_1", sceneId: "scene_1", beatId: "live_hub" },
    acts: [{ id: "act_1", name: "Act" }],
    scenes: [{ id: "scene_1", name: "Scene", entryBeatId: "live_hub" }],
    beats: [
      ...extraBeats,
      {
        id: "live_hub",
        sceneId: "scene_1",
        kind: "liveSet",
        name: "Hub",
        body: {
          listeners: [
            {
              id: "listener_1",
              on: "beat.entered",
              graph: {
                nodes: [
                  { id: "n_evt", type: "event" },
                  {
                    id: "n_apply",
                    type: "applyEffects",
                    effects: [{ op: "increment", key, delta: 1 }],
                  },
                ],
                edges: [{ id: "e1", source: "n_evt", target: "n_apply" }],
              },
            },
          ],
        },
      },
    ],
    edges: { actScene: [], sceneBeat: [], beat: [] },
    entityAttributeDefinitions: {
      story: [],
      act: [{ machineName: "rank", label: "Rank", valueType: "integer" }],
      scene: [{ machineName: "visit_count", label: "Visits", valueType: "integer" }],
      beat: [{ machineName: "mood", label: "Mood", valueType: "integer" }],
      character: [{ machineName: "coins", label: "Coins", valueType: "integer" }],
    },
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

function sceneRulesDocumentWithIncrementKey(
  key: string,
  extraBeats: Array<Record<string, unknown>> = [],
) {
  return parseStoryDocument({
    formatVersion: 1,
    id: "story_rename_scene_rules",
    title: "Rename scene rules",
    version: "1.0.0",
    entry: { actId: "act_1", sceneId: "scene_1", beatId: "live_hub" },
    acts: [{ id: "act_1", name: "Act" }],
    scenes: [
      {
        id: "scene_1",
        name: "Scene",
        entryBeatId: "live_hub",
        sceneRules: [
          {
            id: "rule_1",
            on: "beat.entered",
            when: { beatId: "live_hub" },
            graph: {
              nodes: [
                {
                  id: "n_apply",
                  type: "applyEffects",
                  effects: [{ op: "increment", key, delta: 1 }],
                },
              ],
              edges: [],
            },
          },
        ],
      },
    ],
    beats: [
      ...extraBeats,
      {
        id: "live_hub",
        sceneId: "scene_1",
        kind: "narration",
        name: "Hub entry",
        body: { text: "x" },
      },
    ],
    edges: { actScene: [], sceneBeat: [], beat: [] },
    entityAttributeDefinitions: {
      story: [],
      act: [{ machineName: "rank", label: "Rank", valueType: "integer" }],
      scene: [{ machineName: "visit_count", label: "Visits", valueType: "integer" }],
      beat: [{ machineName: "mood", label: "Mood", valueType: "integer" }],
      character: [{ machineName: "coins", label: "Coins", valueType: "integer" }],
    },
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

function sceneRuleApplyEffectKey(
  document: ReturnType<typeof parseStoryDocument>,
): string | undefined {
  const scene = document.scenes[0];
  const listener = scene?.sceneRules?.[0];
  const applyNode = listener?.graph?.nodes.find((node) => Array.isArray(node.effects));
  const effectEntry = applyNode?.effects?.find(
    (entry) => entry != null && typeof entry === "object" && "key" in entry,
  ) as { key?: string } | undefined;
  return effectEntry?.key;
}

function applyEffectKey(document: ReturnType<typeof parseStoryDocument>): string | undefined {
  const liveSetBeat = document.beats.find((beat) => beat.kind === "liveSet");
  const listener = (
    liveSetBeat?.body as {
      listeners: Array<{ graph: { nodes: Array<{ effects?: Array<{ key?: string } | null> }> } }>;
    }
  )?.listeners[0];
  const applyNode = listener?.graph.nodes.find((node) => Array.isArray(node.effects));
  const effectEntry = applyNode?.effects?.find(
    (entry) => entry != null && typeof entry === "object" && "key" in entry,
  ) as { key?: string } | undefined;
  return effectEntry?.key;
}

describe("rewrite-attribute-path-keys listener apply", () => {
  it.each([
    {
      label: "scene",
      rename: (document: ReturnType<typeof parseStoryDocument>) =>
        renameEntityId(document, "scene", "scene_1", "scene_new"),
      key: "scenes.scene_1.visit_count",
      expected: "scenes.scene_new.visit_count",
    },
    {
      label: "act",
      rename: (document: ReturnType<typeof parseStoryDocument>) =>
        renameEntityId(document, "act", "act_1", "act_new"),
      key: "acts.act_1.rank",
      expected: "acts.act_new.rank",
    },
    {
      label: "beat",
      rename: (document: ReturnType<typeof parseStoryDocument>) =>
        renameEntityId(document, "beat", "beat_old", "beat_new"),
      key: "beats.beat_old.mood",
      expected: "beats.beat_new.mood",
      extraBeats: [
        {
          id: "beat_old",
          sceneId: "scene_1",
          kind: "narration",
          name: "Mood beat",
          body: { text: "x" },
        },
      ],
    },
    {
      label: "character",
      rename: (document: ReturnType<typeof parseStoryDocument>) =>
        renameCharacterId(document, "char_old", "char_new"),
      key: "characters.char_old.coins",
      expected: "characters.char_new.coins",
    },
  ])(
    "rewrites increment keys on Live Set apply when $label is renamed",
    ({ rename, key, expected, extraBeats }) => {
      const document = liveSetDocumentWithIncrementKey(key, extraBeats ?? []);
      const renamed = rename(document);
      expect(applyEffectKey(renamed)).toBe(expected);
    },
  );

  it("rewrites listener-level stateCondition attribute keys when a scene is renamed", () => {
    const document = parseStoryDocument({
      formatVersion: 1,
      id: "story_rename_cond",
      title: "Rename cond",
      version: "1.0.0",
      entry: { actId: "act_1", sceneId: "scene_old", beatId: "live_hub" },
      acts: [{ id: "act_1", name: "Act" }],
      scenes: [{ id: "scene_old", name: "Scene", entryBeatId: "live_hub" }],
      beats: [
        {
          id: "live_hub",
          sceneId: "scene_old",
          kind: "liveSet",
          name: "Hub",
          body: {
            listeners: [
              {
                id: "listener_1",
                on: "beat.entered",
                stateCondition: {
                  op: "eq",
                  source: "attribute",
                  key: "scenes.scene_old.visit_count",
                  value: 1,
                },
                graph: { nodes: [{ id: "n_evt", type: "event" }], edges: [] },
              },
            ],
          },
        },
      ],
      edges: { actScene: [], sceneBeat: [], beat: [] },
      entityAttributeDefinitions: {
        story: [],
        act: [],
        scene: [{ machineName: "visit_count", label: "Visits", valueType: "integer" }],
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
        sets: [],
      },
      randomEncounterAllowances: [],
    });

    const renamed = renameEntityId(document, "scene", "scene_old", "scene_new");
    const listener = (renamed.beats[0]?.body as { listeners: Array<{ stateCondition?: { key?: string } }> })
      .listeners[0];
    expect(listener?.stateCondition?.key).toBe("scenes.scene_new.visit_count");
  });

  it("rewrites graph stateCondition node keys when a scene is renamed", () => {
    const document = parseStoryDocument({
      formatVersion: 1,
      id: "story_rename_node_cond",
      title: "Rename node cond",
      version: "1.0.0",
      entry: { actId: "act_1", sceneId: "scene_old", beatId: "live_hub" },
      acts: [{ id: "act_1", name: "Act" }],
      scenes: [{ id: "scene_old", name: "Scene", entryBeatId: "live_hub" }],
      beats: [
        {
          id: "live_hub",
          sceneId: "scene_old",
          kind: "liveSet",
          name: "Hub",
          body: {
            listeners: [
              {
                id: "listener_1",
                graph: {
                  nodes: [
                    {
                      id: "n_cond",
                      type: "stateCondition",
                      condition: {
                        op: "eq",
                        source: "attribute",
                        key: "scenes.scene_old.visit_count",
                        value: 0,
                      },
                    },
                  ],
                  edges: [],
                },
              },
            ],
          },
        },
      ],
      edges: { actScene: [], sceneBeat: [], beat: [] },
      entityAttributeDefinitions: {
        story: [],
        act: [],
        scene: [{ machineName: "visit_count", label: "Visits", valueType: "integer" }],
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
        sets: [],
      },
      randomEncounterAllowances: [],
    });

    const renamed = renameEntityId(document, "scene", "scene_old", "scene_new");
    const nodes = (
      renamed.beats[0]?.body as {
        listeners: Array<{ graph: { nodes: Array<{ condition?: { key?: string } }> } }>;
      }
    ).listeners[0]?.graph.nodes;
    expect(nodes?.[0]?.condition?.key).toBe("scenes.scene_new.visit_count");
  });

  it("does not throw when listener graph has malformed condition and null effect entry", () => {
    const document = parseStoryDocument({
      formatVersion: 1,
      id: "story_rename_malformed",
      title: "Malformed",
      version: "1.0.0",
      entry: { actId: "act_1", sceneId: "scene_old", beatId: "live_hub" },
      acts: [{ id: "act_1", name: "Act" }],
      scenes: [{ id: "scene_old", name: "Scene", entryBeatId: "live_hub" }],
      beats: [
        {
          id: "live_hub",
          sceneId: "scene_old",
          kind: "liveSet",
          name: "Hub",
          body: {
            listeners: [
              {
                id: "listener_1",
                graph: {
                  nodes: [
                    {
                      id: "n_bad_cond",
                      type: "stateCondition",
                      condition: { op: "and" },
                    },
                    {
                      id: "n_apply",
                      type: "applyEffects",
                      effects: [
                        null,
                        {
                          op: "increment",
                          key: "scenes.scene_old.visit_count",
                          delta: 1,
                        },
                      ],
                    },
                  ],
                  edges: [],
                },
              },
            ],
          },
        },
      ],
      edges: { actScene: [], sceneBeat: [], beat: [] },
      entityAttributeDefinitions: {
        story: [],
        act: [],
        scene: [{ machineName: "visit_count", label: "Visits", valueType: "integer" }],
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
        sets: [],
      },
      randomEncounterAllowances: [],
    });

    expect(() => renameEntityId(document, "scene", "scene_old", "scene_new")).not.toThrow();
    expect(applyEffectKey(renameEntityId(document, "scene", "scene_old", "scene_new"))).toBe(
      "scenes.scene_new.visit_count",
    );
  });
});

describe("rewrite-attribute-path-keys sceneRules apply", () => {
  it.each([
    {
      label: "scene",
      rename: (document: ReturnType<typeof parseStoryDocument>) =>
        renameEntityId(document, "scene", "scene_1", "scene_new"),
      key: "scenes.scene_1.visit_count",
      expected: "scenes.scene_new.visit_count",
    },
    {
      label: "act",
      rename: (document: ReturnType<typeof parseStoryDocument>) =>
        renameEntityId(document, "act", "act_1", "act_new"),
      key: "acts.act_1.rank",
      expected: "acts.act_new.rank",
    },
    {
      label: "beat",
      rename: (document: ReturnType<typeof parseStoryDocument>) =>
        renameEntityId(document, "beat", "beat_old", "beat_new"),
      key: "beats.beat_old.mood",
      expected: "beats.beat_new.mood",
      extraBeats: [
        {
          id: "beat_old",
          sceneId: "scene_1",
          kind: "narration",
          name: "Mood beat",
          body: { text: "x" },
        },
      ],
    },
    {
      label: "character",
      rename: (document: ReturnType<typeof parseStoryDocument>) =>
        renameCharacterId(document, "char_old", "char_new"),
      key: "characters.char_old.coins",
      expected: "characters.char_new.coins",
    },
  ])(
    "rewrites increment keys on sceneRules apply when $label is renamed",
    ({ rename, key, expected, extraBeats }) => {
      const document = sceneRulesDocumentWithIncrementKey(key, extraBeats ?? []);
      const renamed = rename(document);
      expect(sceneRuleApplyEffectKey(renamed)).toBe(expected);
    },
  );

  it("rewrites location attribute keys on sceneRules apply when location id is renamed", () => {
    const document = parseStoryDocument({
      ...sceneRulesDocumentWithIncrementKey("locations.pier_rail.visits"),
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
            id: "harbor_pier",
            name: "Harbor",
            locations: [{ id: "pier_rail", name: "Rail" }],
          },
        ],
      },
      entityAttributeDefinitions: {
        story: [],
        act: [],
        scene: [],
        beat: [],
        character: [],
        location: [{ machineName: "visits", label: "Visits", valueType: "integer" }],
      },
    });

    const afterLocation = renameLocationId(document, "harbor_pier", "pier_rail", "pier_north");
    expect(sceneRuleApplyEffectKey(afterLocation)).toBe("locations.pier_north.visits");
  });
});

function beatListenersDocumentWithIncrementKey(
  key: string,
  extraBeats: Array<Record<string, unknown>> = [],
) {
  return parseStoryDocument({
    formatVersion: 1,
    id: "story_rename_beat_listeners",
    title: "Rename beat listeners",
    version: "1.0.0",
    entry: { actId: "act_1", sceneId: "scene_1", beatId: "move" },
    acts: [{ id: "act_1", name: "Act" }],
    scenes: [{ id: "scene_1", name: "Scene", entryBeatId: "move" }],
    beats: [
      ...extraBeats,
      {
        id: "move",
        sceneId: "scene_1",
        kind: "moveCharacter",
        name: "Move",
        body: { steps: [] },
        beatListeners: [
          {
            id: "bl_1",
            on: "beat.entered",
            when: { beatId: "move" },
            graph: {
              nodes: [
                {
                  id: "n_apply",
                  type: "applyEffects",
                  effects: [{ op: "increment", key, delta: 1 }],
                },
              ],
              edges: [],
            },
          },
        ],
      },
    ],
    edges: { actScene: [], sceneBeat: [], beat: [] },
    entityAttributeDefinitions: {
      story: [],
      act: [{ machineName: "rank", label: "Rank", valueType: "integer" }],
      scene: [{ machineName: "visit_count", label: "Visits", valueType: "integer" }],
      beat: [{ machineName: "mood", label: "Mood", valueType: "integer" }],
      character: [{ machineName: "coins", label: "Coins", valueType: "integer" }],
    },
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

function beatListenerApplyEffectKey(
  document: ReturnType<typeof parseStoryDocument>,
): string | undefined {
  const beat = document.beats.find((item) => item.id === "move");
  const listener = (
    beat as { beatListeners?: Array<{ graph: { nodes: Array<{ effects?: unknown[] }> } }> }
  )?.beatListeners?.[0];
  const applyNode = listener?.graph.nodes.find((node) => Array.isArray(node.effects));
  const effectEntry = applyNode?.effects?.find(
    (entry) => entry != null && typeof entry === "object" && "key" in entry,
  ) as { key?: string } | undefined;
  return effectEntry?.key;
}

describe("rewrite-attribute-path-keys beatListeners apply", () => {
  it.each([
    {
      label: "scene",
      rename: (document: ReturnType<typeof parseStoryDocument>) =>
        renameEntityId(document, "scene", "scene_1", "scene_new"),
      key: "scenes.scene_1.visit_count",
      expected: "scenes.scene_new.visit_count",
    },
    {
      label: "character",
      rename: (document: ReturnType<typeof parseStoryDocument>) =>
        renameCharacterId(document, "char_old", "char_new"),
      key: "characters.char_old.coins",
      expected: "characters.char_new.coins",
    },
  ])(
    "rewrites increment keys on beatListeners apply when $label is renamed",
    ({ rename, key, expected }) => {
      const document = beatListenersDocumentWithIncrementKey(key);
      const renamed = rename(document);
      expect(beatListenerApplyEffectKey(renamed)).toBe(expected);
    },
  );
});