import { defaultEntityAttributeDefinitions, parseStoryDocument } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { isStoryPlayReady } from "./story-play-ready.js";
import { validateEntityAttributes } from "./entity-attribute-validation.js";
import { storyValidationService } from "./story-validation-service.js";

function baseDocument(overrides: Record<string, unknown> = {}) {
  return parseStoryDocument({
    formatVersion: 1,
    id: "story_attr",
    title: "Attr story",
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
      { id: "beat_1", sceneId: "scene_1", kind: "narration", name: "Beat", body: { text: "Hi" } },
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

describe("validateEntityAttributes", () => {
  it("rejects duplicate and reserved machine names", () => {
    const document = baseDocument({
      entityAttributeDefinitions: {
        ...defaultEntityAttributeDefinitions(),
        scene: [
          { machineName: "tension_level", label: "A", valueType: "integer" },
          { machineName: "tension_level", label: "B", valueType: "integer" },
        ],
      },
    });
    const { errors } = validateEntityAttributes(document);
    expect(errors.some((issue) => issue.code === "DUPLICATE_ATTRIBUTE_MACHINE_NAME")).toBe(
      true,
    );

    const reserved = baseDocument({
      entityAttributeDefinitions: {
        ...defaultEntityAttributeDefinitions(),
        scene: [{ machineName: "name", label: "Bad", valueType: "string" }],
      },
    });
    expect(
      validateEntityAttributes(reserved).errors.some(
        (issue) => issue.code === "INVALID_MACHINE_NAME",
      ),
    ).toBe(true);
  });

  it("rejects values that do not match the definition type", () => {
    const document = baseDocument({
      scenes: [
        {
          id: "scene_1",
          name: "Scene",
          entryBeatId: "beat_1",
          attributeValues: { tension_level: 2.5 },
        },
      ],
    });
    const { errors } = validateEntityAttributes(document);
    expect(errors.some((issue) => issue.code === "ATTRIBUTE_VALUE_TYPE_MISMATCH")).toBe(
      true,
    );
  });

  it("emits EMPTY_ENTITY_NAME warnings for story, act, scene, and beat", () => {
    const document = baseDocument({
      title: "   ",
      acts: [{ id: "act_1", name: "" }],
      scenes: [
        {
          id: "scene_1",
          name: "",
          entryBeatId: "beat_1",
        },
      ],
      beats: [
        {
          id: "beat_1",
          sceneId: "scene_1",
          kind: "narration",
          name: "",
          body: { text: "Hi" },
        },
      ],
    });
    const { warnings } = storyValidationService.validate(document);
    const codes = warnings
      .filter((issue) => issue.code === "EMPTY_ENTITY_NAME")
      .map((issue) => issue.path);
    expect(codes).toEqual(
      expect.arrayContaining(["title", "acts/act_1", "scenes/scene_1", "beats/beat_1"]),
    );
    expect(isStoryPlayReady({ errors: [], warnings })).toBe(true);
  });

  it("emits EMPTY_ENTITY_NAME warning for empty Set Name at libraries/sets/{id}/name", () => {
    const setId = "dockside_stage";
    const document = baseDocument({
      libraries: {
        characters: [],
        attributes: [],
        objects: [],
        plotElements: [],
        locations: [],
        flags: [],
        assets: [],
        sets: [{ id: setId, name: "   " }],
      },
      scenes: [
        {
          id: "scene_1",
          name: "Scene",
          entryBeatId: "beat_1",
          attachedSetIds: [setId],
          activeSetId: setId,
        },
      ],
    });
    const result = storyValidationService.validate(document);
    const emptySetWarnings = result.warnings.filter(
      (issue) => issue.code === "EMPTY_ENTITY_NAME" && issue.path === `libraries/sets/${setId}/name`,
    );
    expect(emptySetWarnings).toHaveLength(1);
    expect(emptySetWarnings[0]?.message).toMatch(/Set Name is empty/i);
    expect(isStoryPlayReady(result)).toBe(true);
  });

  it("validates character instance values under libraries/characters/{id}/attributeValues", () => {
    const characterId = "alice";
    const document = baseDocument({
      libraries: {
        characters: [
          { id: characterId, name: "Alice", attributeValues: { resolve: 2.5 } },
        ],
        attributes: [],
        objects: [],
        plotElements: [],
        locations: [],
        flags: [],
        assets: [],
        sets: [],
      },
      entityAttributeDefinitions: {
        ...defaultEntityAttributeDefinitions(),
        character: [
          { machineName: "resolve", label: "Resolve", valueType: "integer" },
        ],
      },
    });
    const { errors } = validateEntityAttributes(document);
    expect(
      errors.some(
        (issue) =>
          issue.code === "ATTRIBUTE_VALUE_TYPE_MISMATCH" &&
          issue.path === `libraries/characters/${characterId}/attributeValues/resolve`,
      ),
    ).toBe(true);
  });

  it("validates location instance values under libraries/sets/{setId}/locations/{id}/attributeValues", () => {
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
            name: "Harbor",
            locations: [
              { id: "pier_rail", name: "Pier", attributeValues: { capacity: 2.5 } },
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
    const { errors } = validateEntityAttributes(document);
    expect(
      errors.some(
        (issue) =>
          issue.code === "ATTRIBUTE_VALUE_TYPE_MISMATCH" &&
          issue.path ===
            "libraries/sets/harbor_pier/locations/pier_rail/attributeValues/capacity",
      ),
    ).toBe(true);
  });

  it("emits EMPTY_ENTITY_NAME warning for empty Character name without blocking play-ready alone", () => {
    const characterId = "alice";
    const setId = "play_ready_set";
    const document = baseDocument({
      libraries: {
        characters: [{ id: characterId, name: "   " }],
        attributes: [],
        objects: [],
        plotElements: [],
        locations: [],
        flags: [],
        assets: [],
        sets: [{ id: setId, name: "Stage" }],
      },
      scenes: [
        {
          id: "scene_1",
          name: "Scene",
          entryBeatId: "beat_1",
          attachedSetIds: [setId],
          activeSetId: setId,
          attachedCharacterIds: [characterId],
        },
      ],
    });
    const result = storyValidationService.validate(document);
    const emptyNameWarnings = result.warnings.filter(
      (issue) =>
        issue.code === "EMPTY_ENTITY_NAME" &&
        issue.path === `libraries/characters/${characterId}/name`,
    );
    expect(emptyNameWarnings).toHaveLength(1);
    expect(emptyNameWarnings[0]?.message).toMatch(/Character Name is empty/i);
    expect(isStoryPlayReady(result)).toBe(true);
  });

  it("emits LEGACY_LIBRARY_ATTRIBUTES warning without blocking play-ready", () => {
    const setId = "play_ready_set";
    const document = baseDocument({
      libraries: {
        characters: [],
        attributes: [{ key: "legacy", initial: 1 }],
        objects: [],
        plotElements: [],
        locations: [],
        flags: [],
        assets: [],
        sets: [{ id: setId, name: "Stage" }],
      },
      scenes: [
        {
          id: "scene_1",
          name: "Scene",
          entryBeatId: "beat_1",
          attachedSetIds: [setId],
          activeSetId: setId,
        },
      ],
    });
    const result = storyValidationService.validate(document);
    expect(result.warnings.some((issue) => issue.code === "LEGACY_LIBRARY_ATTRIBUTES")).toBe(
      true,
    );
    expect(isStoryPlayReady(result)).toBe(true);
  });
});