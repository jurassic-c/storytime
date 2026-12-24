import { defaultEntityAttributeDefinitions, parseStoryDocument } from "@storytime/schema";
import type { StoryDocument } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import {
  characterHasDefinitionReference,
  collectAttributeReferenceKeys,
  isCharacterDefinitionInUse,
  isLocationDefinitionInUse,
  isSceneDefinitionInUse,
  sceneHasDefinitionReference,
  validateAttributeReferences,
} from "./attribute-reference-index.js";
import { changeAttributeDefinitionValueType } from "./change-attribute-definition-value-type.js";

function baseDocument(overrides: Record<string, unknown> = {}) {
  return parseStoryDocument({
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
        attachedSetIds: [],
        attachedCharacterIds: [],
        sceneRules: [],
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
        beatListeners: [],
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
    ...overrides,
  });
}

describe("collectAttributeReferenceKeys", () => {
  it("collects keys from beat enter gates, onEnter effects, and beat edge gates/effects", () => {
    const document = baseDocument({
      beats: [
        {
          id: "beat_1",
          sceneId: "scene_1",
          kind: "narration",
          name: "Beat",
          body: { text: "Hi" },
          enterGates: [{ op: "gt", key: "scenes.scene_1.tension_level", value: 1 }],
          onEnter: [{ op: "setAttribute", key: "scenes.scene_1.tension_level", value: 3 }],
        },
      ],
      edges: {
        actScene: [],
        sceneBeat: [],
        beat: [
          {
            id: "path_1",
            fromBeatId: "beat_1",
            toBeatId: "beat_2",
            gates: [{ op: "eq", source: "attribute", key: "scenes.foo.removed_field", value: 1 }],
            effects: [{ op: "setAttribute", key: "visit_count", value: 1 }],
          },
        ],
      },
    });

    const keys = collectAttributeReferenceKeys(document);
    expect(keys).toEqual(
      expect.arrayContaining([
        "scenes.scene_1.tension_level",
        "scenes.foo.removed_field",
        "visit_count",
      ]),
    );
  });

  it("on-enter walkEffects collects path-shaped increment keys and ignores non-path increment keys", () => {
    const document = baseDocument({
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
    });

    const keys = collectAttributeReferenceKeys(document);
    expect(keys).toContain("scenes.scene_1.tension_level");
    expect(keys).not.toContain("orphan_counter");
  });

  it("collects keys from sceneRules apply and stateCondition rows", () => {
    const document = baseDocument({
      scenes: [
        {
          id: "scene_1",
          name: "Scene",
          entryBeatId: "beat_1",
          sceneRules: [
            {
              id: "rule_1",
              stateCondition: {
                op: "eq",
                source: "attribute",
                key: "scenes.scene_1.tension_level",
                value: 1,
              },
              graph: {
                nodes: [
                  {
                    id: "n_apply",
                    type: "applyEffects",
                    effects: [
                      { op: "toggle", key: "scenes.scene_1.tension_level" },
                      { op: "setAttribute", key: "scenes.scene_1.tension_level", value: 2 },
                    ],
                  },
                ],
                edges: [],
              },
            },
          ],
        },
      ],
    });

    const keys = collectAttributeReferenceKeys(document);
    expect(keys.filter((key) => key.includes("tension_level")).length).toBeGreaterThanOrEqual(1);
  });

  it("collects keys from beatListeners apply and stateCondition rows", () => {
    const document = baseDocument({
      beats: [
        {
          id: "narr",
          sceneId: "scene_1",
          kind: "narration",
          name: "Narr",
          body: { text: "Hi" },
          beatListeners: [
            {
              id: "bl_1",
              on: "beat.entered",
              when: { beatId: "narr" },
              stateCondition: {
                op: "eq",
                source: "attribute",
                key: "scenes.scene_1.tension_level",
                value: 1,
              },
              graph: {
                nodes: [
                  {
                    id: "n_apply",
                    type: "applyEffects",
                    effects: [{ op: "toggle", key: "scenes.scene_1.tension_level" }],
                  },
                ],
                edges: [],
              },
            },
          ],
        },
      ],
    });

    const keys = collectAttributeReferenceKeys(document);
    expect(keys.filter((key) => key.includes("tension_level")).length).toBeGreaterThanOrEqual(1);
  });

  it("collects path-shaped increment keys from Live Set apply listeners and stateCondition attributes", () => {
    const document = baseDocument({
      beats: [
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
                stateCondition: {
                  op: "eq",
                  source: "attribute",
                  key: "characters.alice.resolve",
                  value: 1,
                },
                graph: {
                  nodes: [
                    { id: "n_evt", type: "event" },
                    {
                      id: "n_apply",
                      type: "applyEffects",
                      effects: [
                        { op: "increment", key: "scenes.scene_1.tension_level", delta: 1 },
                        { op: "increment", key: "flat_counter" },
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
      libraries: {
        characters: [{ id: "alice", name: "Alice" }],
        attributes: [],
        objects: [],
        plotElements: [],
        locations: [],
        sets: [],
        flags: [],
        assets: [],
      },
      entityAttributeDefinitions: {
        ...defaultEntityAttributeDefinitions(),
        scene: [
          { machineName: "tension_level", label: "Tension", valueType: "integer" },
        ],
        character: [{ machineName: "resolve", label: "Resolve", valueType: "integer" }],
      },
    });

    const keys = collectAttributeReferenceKeys(document);
    expect(keys).toEqual(
      expect.arrayContaining([
        "scenes.scene_1.tension_level",
        "characters.alice.resolve",
      ]),
    );
    expect(keys).not.toContain("flat_counter");
  });

  it("collects location path keys on relative ops in onEnter effects", () => {
    const document = baseDocument({
      beats: [
        {
          id: "beat_1",
          sceneId: "scene_1",
          kind: "narration",
          name: "Beat",
          body: { text: "Hi" },
          onEnter: [{ op: "increment", key: "locations.loc_cellar.visits", delta: 1 }],
        },
      ],
      libraries: {
        characters: [],
        attributes: [],
        objects: [],
        plotElements: [],
        locations: [],
        sets: [
          {
            id: "harbor",
            name: "Harbor",
            locations: [{ id: "loc_cellar", name: "Cellar" }],
          },
        ],
        flags: [],
        assets: [],
      },
      entityAttributeDefinitions: {
        ...defaultEntityAttributeDefinitions(),
        location: [{ machineName: "visits", label: "Visits", valueType: "integer" }],
      },
    });

    expect(collectAttributeReferenceKeys(document)).toContain("locations.loc_cellar.visits");
  });

  it("ignores flag-source eq gates", () => {
    const document = baseDocument({
      edges: {
        actScene: [],
        sceneBeat: [],
        beat: [
          {
            id: "path_flag",
            fromBeatId: "beat_1",
            gates: [{ op: "eq", source: "flag", key: "harbor_open", value: true }],
          },
        ],
      },
    });
    expect(collectAttributeReferenceKeys(document)).toEqual([]);
  });
});

describe("validateAttributeReferences", () => {
  it("reports UNKNOWN_ATTRIBUTE_REFERENCE for missing field paths and flat keys", () => {
    const document = baseDocument({
      edges: {
        actScene: [],
        sceneBeat: [],
        beat: [
          {
            id: "path_bad",
            fromBeatId: "beat_1",
            gates: [{ op: "eq", source: "attribute", key: "scenes.foo.removed_field", value: 1 }],
            effects: [{ op: "setAttribute", key: "visit_count", value: 1 }],
          },
        ],
      },
    });

    const { errors } = validateAttributeReferences(document);
    const codes = errors.map((issue) => issue.code);
    expect(codes.filter((code) => code === "UNKNOWN_ATTRIBUTE_REFERENCE").length).toBe(2);
    expect(errors.some((issue) => issue.message.includes("visit_count"))).toBe(true);
    expect(
      errors.some((issue) => issue.message.includes("scenes.foo.removed_field")),
    ).toBe(true);
  });

  it("reports UNKNOWN_ATTRIBUTE_REFERENCE for increment on an unknown location id", () => {
    const document = baseDocument({
      beats: [
        {
          id: "beat_1",
          sceneId: "scene_1",
          kind: "narration",
          name: "Beat",
          body: { text: "Hi" },
          onEnter: [{ op: "increment", key: "locations.missing_cellar.visits", delta: 1 }],
        },
      ],
      entityAttributeDefinitions: {
        ...defaultEntityAttributeDefinitions(),
        location: [{ machineName: "visits", label: "Visits", valueType: "integer" }],
      },
    });

    const { errors } = validateAttributeReferences(document);
    expect(
      errors.some(
        (issue) =>
          issue.code === "UNKNOWN_ATTRIBUTE_REFERENCE" &&
          issue.message.includes("missing_cellar"),
      ),
    ).toBe(true);
  });

  it("resolves characters paths when the character exists in the library", () => {
    const document = baseDocument({
      libraries: {
        characters: [{ id: "alice", name: "Alice" }],
        attributes: [],
        objects: [],
        plotElements: [],
        locations: [],
        sets: [],
        flags: [],
        assets: [],
      },
      entityAttributeDefinitions: {
        ...defaultEntityAttributeDefinitions(),
        character: [
          { machineName: "resolve", label: "Resolve", valueType: "integer" },
        ],
      },
      beats: [
        {
          id: "beat_1",
          sceneId: "scene_1",
          kind: "narration",
          name: "Beat",
          body: { text: "Hi" },
          enterGates: [{ op: "gt", key: "characters.alice.resolve", value: 1 }],
        },
      ],
    });

    const { errors } = validateAttributeReferences(document);
    expect(errors.filter((issue) => issue.code === "UNKNOWN_ATTRIBUTE_REFERENCE")).toEqual([]);
  });

  it("reports ATTRIBUTE_DEFINITION_IN_USE when refs target a removed scene definition", () => {
    const document = baseDocument({
      entityAttributeDefinitions: {
        ...defaultEntityAttributeDefinitions(),
        scene: [],
      },
      edges: {
        actScene: [],
        sceneBeat: [],
        beat: [
          {
            id: "path_ref",
            fromBeatId: "beat_1",
            gates: [{ op: "gt", key: "scenes.scene_1.tension_level", value: 0 }],
          },
        ],
      },
    });

    const { errors } = validateAttributeReferences(document);
    expect(errors.some((issue) => issue.code === "ATTRIBUTE_DEFINITION_IN_USE")).toBe(true);
  });
});

describe("isSceneDefinitionInUse", () => {
  it("is true when any scene has a value including false or zero", () => {
    const withFalse = baseDocument({
      scenes: [
        {
          id: "scene_1",
          name: "Scene",
          entryBeatId: "beat_1",
          attributeValues: { tension_level: false },
        },
      ],
      entityAttributeDefinitions: {
        ...defaultEntityAttributeDefinitions(),
        scene: [
          { machineName: "tension_level", label: "Tension", valueType: "boolean" },
        ],
      },
    });
    expect(isSceneDefinitionInUse(withFalse, "tension_level")).toBe(true);

    const withZero = baseDocument({
      scenes: [
        {
          id: "scene_1",
          name: "Scene",
          entryBeatId: "beat_1",
          attributeValues: { tension_level: 0 },
        },
      ],
    });
    expect(isSceneDefinitionInUse(withZero, "tension_level")).toBe(true);
  });

  it("is true when gates reference the machine name", () => {
    const document = baseDocument({
      scenes: [
        {
          id: "scene_1",
          name: "Scene",
          entryBeatId: "beat_1",
        },
      ],
      edges: {
        actScene: [],
        sceneBeat: [],
        beat: [
          {
            id: "path_ref",
            fromBeatId: "beat_1",
            gates: [{ op: "gt", key: "scenes.scene_1.tension_level", value: 0 }],
          },
        ],
      },
    });
    expect(isSceneDefinitionInUse(document, "tension_level")).toBe(true);
  });
});

describe("sceneHasDefinitionReference", () => {
  it("is false when only instance values exist (no gate/effect refs)", () => {
    const document = baseDocument({
      scenes: [
        {
          id: "scene_1",
          name: "Scene",
          entryBeatId: "beat_1",
          attributeValues: { tension_level: 3 },
        },
      ],
    });
    expect(sceneHasDefinitionReference(document, "tension_level")).toBe(false);
    expect(isSceneDefinitionInUse(document, "tension_level")).toBe(true);
  });

  it("is true when gates reference the machine name", () => {
    const document = baseDocument({
      edges: {
        actScene: [],
        sceneBeat: [],
        beat: [
          {
            id: "path_ref",
            fromBeatId: "beat_1",
            gates: [{ op: "gt", key: "scenes.scene_1.tension_level", value: 0 }],
          },
        ],
      },
    });
    expect(sceneHasDefinitionReference(document, "tension_level")).toBe(true);
  });
});

describe("isCharacterDefinitionInUse", () => {
  it("is true when a library character has a value or gates reference the field", () => {
    const withValue = baseDocument({
      libraries: {
        characters: [{ id: "alice", name: "Alice", attributeValues: { resolve: 1 } }],
        attributes: [],
        objects: [],
        plotElements: [],
        locations: [],
        sets: [],
        flags: [],
        assets: [],
      },
      entityAttributeDefinitions: {
        ...defaultEntityAttributeDefinitions(),
        character: [
          { machineName: "resolve", label: "Resolve", valueType: "integer" },
        ],
      },
    });
    expect(isCharacterDefinitionInUse(withValue, "resolve")).toBe(true);
    expect(characterHasDefinitionReference(withValue, "resolve")).toBe(false);

    const withGate = baseDocument({
      libraries: {
        characters: [{ id: "alice", name: "Alice" }],
        attributes: [],
        objects: [],
        plotElements: [],
        locations: [],
        sets: [],
        flags: [],
        assets: [],
      },
      entityAttributeDefinitions: {
        ...defaultEntityAttributeDefinitions(),
        character: [
          { machineName: "resolve", label: "Resolve", valueType: "integer" },
        ],
      },
      beats: [
        {
          id: "beat_1",
          sceneId: "scene_1",
          kind: "narration",
          name: "Beat",
          body: { text: "Hi" },
          enterGates: [{ op: "gt", key: "characters.alice.resolve", value: 0 }],
        },
      ],
    });
    expect(isCharacterDefinitionInUse(withGate, "resolve")).toBe(true);
    expect(characterHasDefinitionReference(withGate, "resolve")).toBe(true);
  });
});

describe("isLocationDefinitionInUse", () => {
  it("is true when a nested location has a value for the definition", () => {
    const document = baseDocument({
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
            name: "Harbor pier",
            locations: [
              { id: "pier_rail", name: "Pier rail", attributeValues: { capacity: 4 } },
            ],
          },
        ],
      },
      entityAttributeDefinitions: {
        ...defaultEntityAttributeDefinitions(),
        location: [
          { machineName: "capacity", label: "Capacity", valueType: "integer" },
        ],
      },
    });
    expect(isLocationDefinitionInUse(document, "capacity")).toBe(true);
    expect(isLocationDefinitionInUse(document, "unused")).toBe(false);
  });
});

describe("changeAttributeDefinitionValueType", () => {
  it("clears incompatible instance values and keeps coercible integers", () => {
    const document = baseDocument({
      entityAttributeDefinitions: {
        ...defaultEntityAttributeDefinitions(),
        scene: [
          { machineName: "score", label: "Score", valueType: "string" },
        ],
      },
      scenes: [
        {
          id: "scene_1",
          name: "A",
          entryBeatId: "beat_1",
          attributeValues: { score: "hello" },
        },
        {
          id: "scene_2",
          name: "B",
          entryBeatId: "beat_1",
          attributeValues: { score: "42" },
        },
      ],
    });

    const next = changeAttributeDefinitionValueType(document, "scene", "score", "integer");
    expect(next.scenes[0]?.attributeValues?.score).toBeUndefined();
    expect(next.scenes[1]?.attributeValues?.score).toBe(42);
  });
});