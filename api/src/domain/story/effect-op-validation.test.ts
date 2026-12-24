import { defaultEntityAttributeDefinitions, parseStoryDocument } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { validateEffectOpsAgainstAttributeDefs } from "./effect-op-validation.js";
import { storyValidationService } from "./story-validation-service.js";

function baseDocument(overrides: Record<string, unknown> = {}) {
  return parseStoryDocument({
    formatVersion: 1,
    id: "story_effect_ops",
    title: "Effect ops",
    version: "1.0.0",
    entry: { actId: "act_1", sceneId: "scene_1", beatId: "beat_1" },
    acts: [{ id: "act_1", name: "Act" }],
    scenes: [{ id: "scene_1", name: "Scene", entryBeatId: "beat_1" }],
    beats: [
      {
        id: "beat_1",
        sceneId: "scene_1",
        kind: "narration",
        name: "Beat",
        body: { text: "Hi" },
      },
    ],
    edges: { actScene: [], sceneBeat: [], beat: [] },
    entityAttributeDefinitions: {
      ...defaultEntityAttributeDefinitions(),
      scene: [
        { machineName: "visit_count", label: "Visits", valueType: "integer" },
        { machineName: "chosen_option", label: "Chosen", valueType: "string" },
        { machineName: "lights_on", label: "Lights", valueType: "boolean" },
      ],
      character: [{ machineName: "coins", label: "Coins", valueType: "integer" }],
      location: [{ machineName: "visits", label: "Visits", valueType: "integer" }],
    },
    libraries: {
      characters: [{ id: "char_1", name: "Hero", attributeValues: {} }],
      attributes: [],
      objects: [],
      plotElements: [],
      locations: [],
      flags: [
        { key: "ready_flag", initial: true },
        { key: "score_flag", initial: "3" },
        { key: "bool_flag", initial: false },
      ],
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
    ...overrides,
  });
}

describe("validateEffectOpsAgainstAttributeDefs", () => {
  it.each([
    {
      label: "increment on integer scene attribute",
      effect: { op: "increment" as const, key: "scenes.scene_1.visit_count" },
      expectInvalid: false,
    },
    {
      label: "increment on boolean scene attribute",
      effect: { op: "increment" as const, key: "scenes.scene_1.lights_on" },
      expectInvalid: true,
    },
    {
      label: "decrement on string scene attribute",
      effect: { op: "decrement" as const, key: "scenes.scene_1.chosen_option" },
      expectInvalid: true,
    },
    {
      label: "toggle on numeric scene attribute",
      effect: { op: "toggle" as const, key: "scenes.scene_1.visit_count" },
      expectInvalid: true,
    },
    {
      label: "increment on numeric-string flag",
      effect: { op: "increment" as const, key: "score_flag" },
      expectInvalid: false,
    },
    {
      label: "increment on boolean flag",
      effect: { op: "increment" as const, key: "bool_flag" },
      expectInvalid: true,
    },
    {
      label: "increment on integer location attribute",
      effect: { op: "increment" as const, key: "locations.loc_cellar.visits" },
      expectInvalid: false,
    },
  ])("$label", ({ effect, expectInvalid }) => {
    const document = baseDocument({
      beats: [
        {
          id: "beat_1",
          sceneId: "scene_1",
          kind: "narration",
          name: "Beat",
          body: { text: "Hi" },
          onEnter: [effect],
        },
      ],
    });

    const issues = validateEffectOpsAgainstAttributeDefs(document);
    const hasInvalid = issues.some((issue) => issue.code === "INVALID_RELATIVE_EFFECT_TARGET");
    expect(hasInvalid).toBe(expectInvalid);
  });

  it("reports INVALID_RELATIVE_EFFECT_TARGET on scene rule apply effects", () => {
    const document = baseDocument({
      scenes: [
        {
          id: "scene_1",
          name: "Scene",
          entryBeatId: "beat_1",
          sceneRules: [
            {
              id: "rule_1",
              graph: {
                nodes: [
                  {
                    id: "n_apply",
                    type: "applyEffects",
                    effects: [{ op: "increment", key: "scenes.scene_1.visit_count" }],
                  },
                ],
                edges: [],
              },
            },
          ],
        },
      ],
      entityAttributeDefinitions: {
        ...defaultEntityAttributeDefinitions(),
        scene: [
          {
            machineName: "visit_count",
            label: "Visits",
            valueType: "boolean",
          },
        ],
      },
    });

    const issues = validateEffectOpsAgainstAttributeDefs(document);
    expect(issues.some((issue) => issue.code === "INVALID_RELATIVE_EFFECT_TARGET")).toBe(true);
    expect(issues.find((issue) => issue.code === "INVALID_RELATIVE_EFFECT_TARGET")).toMatchObject({
      sceneId: "scene_1",
      path: "scenes/scene_1/sceneRules/rule_1/applyEffects",
    });
  });

  it("reports INVALID_RELATIVE_EFFECT_TARGET on beat listener apply effects", () => {
    const document = baseDocument({
      beats: [
        {
          id: "narr",
          sceneId: "scene_1",
          kind: "narration",
          name: "Narration",
          body: { text: "Hi" },
          beatListeners: [
            {
              id: "bl_1",
              on: "beat.entered",
              graph: {
                nodes: [
                  {
                    id: "n_apply",
                    type: "applyEffects",
                    effects: [{ op: "increment", key: "scenes.scene_1.visit_count" }],
                  },
                ],
                edges: [],
              },
            },
          ],
        },
      ],
      entityAttributeDefinitions: {
        ...defaultEntityAttributeDefinitions(),
        scene: [
          {
            machineName: "visit_count",
            label: "Visits",
            valueType: "boolean",
          },
        ],
      },
    });

    const issues = validateEffectOpsAgainstAttributeDefs(document);
    expect(issues.some((issue) => issue.code === "INVALID_RELATIVE_EFFECT_TARGET")).toBe(true);
    expect(issues.find((issue) => issue.code === "INVALID_RELATIVE_EFFECT_TARGET")).toMatchObject({
      beatId: "narr",
      path: "beats/narr/beatListeners/bl_1/applyEffects",
    });
  });

  it("reports INVALID_RELATIVE_EFFECT_TARGET on Live Set listener apply effects", () => {
    const document = baseDocument({
      beats: [
        {
          id: "live_1",
          sceneId: "scene_1",
          kind: "liveSet",
          name: "Hub",
          body: {
            listeners: [
              {
                id: "listener_1",
                graph: {
                  nodes: [
                    { id: "n_apply", type: "applyEffects", effects: [{ op: "toggle", key: "scenes.scene_1.visit_count" }] },
                  ],
                  edges: [],
                },
              },
            ],
          },
        },
      ],
    });

    const issues = validateEffectOpsAgainstAttributeDefs(document);
    expect(issues.some((issue) => issue.code === "INVALID_RELATIVE_EFFECT_TARGET")).toBe(true);
  });

  it("allows decrement on integer character attribute on beat edge effects", () => {
    const document = baseDocument({
      beats: [
        {
          id: "beat_1",
          sceneId: "scene_1",
          kind: "narration",
          name: "Beat",
          body: { text: "Hi" },
        },
        {
          id: "beat_2",
          sceneId: "scene_1",
          kind: "narration",
          name: "Next",
          body: { text: "Bye" },
        },
      ],
      edges: {
        actScene: [],
        sceneBeat: [],
        beat: [
          {
            id: "edge_1",
            fromBeatId: "beat_1",
            toBeatId: "beat_2",
            kind: "auto",
            effects: [{ op: "decrement", key: "characters.char_1.coins" }],
          },
        ],
      },
    });

    const issues = validateEffectOpsAgainstAttributeDefs(document);
    expect(issues).toHaveLength(0);
  });

  it("is wired into storyValidationService", () => {
    const document = baseDocument({
      beats: [
        {
          id: "beat_1",
          sceneId: "scene_1",
          kind: "narration",
          name: "Beat",
          body: { text: "Hi" },
          onEnter: [{ op: "increment", key: "scenes.scene_1.lights_on" }],
        },
      ],
    });

    const result = storyValidationService.validate(document);
    expect(
      result.errors.some((issue) => issue.code === "INVALID_RELATIVE_EFFECT_TARGET"),
    ).toBe(true);
  });
});