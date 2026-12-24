import type { GateExpression, StoryDocument } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { setAttributePath } from "./attribute-path-resolver.js";
import {
  DEFAULT_GATE_FAILURE_REASON,
  evaluateEdgeAvailable,
  evaluateEnterGates,
  evaluateGateExpression,
} from "./gate-evaluator.js";
import { bootstrapLiveState } from "./live-state-bootstrap.js";

function documentWithSceneCourage(initial: number): StoryDocument {
  return {
    formatVersion: 1,
    id: "story_gate",
    title: "Gates",
    version: "1.0.0",
    entry: { actId: "act_1", sceneId: "scene_1", beatId: "beat_1" },
    acts: [{ id: "act_1", name: "Act" }],
    scenes: [
      {
        id: "scene_1",
        name: "Scene",
        entryBeatId: "beat_1",
        attributeValues: { courage: initial },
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
}

describe("gate-evaluator", () => {
  it("evaluates eq on flags and attribute dot paths", () => {
    const state = bootstrapLiveState(documentWithSceneCourage(5));

    const flagGate: GateExpression = {
      op: "eq",
      source: "flag",
      key: "harbor_open",
      value: true,
    };
    expect(evaluateGateExpression(flagGate, state)).toBe(false);

    state.flags.set("harbor_open", true);
    expect(evaluateGateExpression(flagGate, state)).toBe(true);

    const attrGate: GateExpression = {
      op: "eq",
      source: "attribute",
      key: "scenes.scene_1.courage",
      value: 5,
    };
    expect(evaluateGateExpression(attrGate, state)).toBe(true);
  });

  it("evaluates gt, hasObject, and boolean compose ops", () => {
    const state = bootstrapLiveState(documentWithSceneCourage(3));
    setAttributePath(state.attributes, "scenes.scene_1.courage", 3);
    state.inventory.set("obj_key", 1);

    expect(
      evaluateGateExpression(
        { op: "gt", key: "scenes.scene_1.courage", value: 2 },
        state,
      ),
    ).toBe(true);
    expect(
      evaluateGateExpression({ op: "hasObject", objectId: "obj_key" }, state),
    ).toBe(true);
    expect(
      evaluateGateExpression(
        {
          op: "and",
          gates: [
            { op: "gt", key: "scenes.scene_1.courage", value: 2 },
            { op: "hasObject", objectId: "obj_key" },
          ],
        },
        state,
      ),
    ).toBe(true);
    expect(
      evaluateGateExpression(
        { op: "not", gate: { op: "hasObject", objectId: "missing" } },
        state,
      ),
    ).toBe(true);
  });

  it("treats missing edge gates as available", () => {
    const state = bootstrapLiveState(documentWithSceneCourage(0));
    expect(evaluateEdgeAvailable({ gates: undefined }, state).available).toBe(true);
    expect(
      evaluateEdgeAvailable(
        { gates: [{ op: "eq", source: "flag", key: "harbor_open", value: true }] },
        state,
      ).available,
    ).toBe(false);
    expect(
      evaluateEdgeAvailable(
        { gates: [{ op: "eq", source: "flag", key: "harbor_open", value: true }] },
        state,
      ).reason,
    ).toBe(DEFAULT_GATE_FAILURE_REASON);
  });

  it("evaluates gates on characters attribute paths after bootstrap", () => {
    const document = {
      ...documentWithSceneCourage(0),
      libraries: {
        ...documentWithSceneCourage(0).libraries,
        characters: [
          {
            id: "alice",
            name: "Alice",
            attributeValues: { resolve: 4 },
          },
        ],
      },
      entityAttributeDefinitions: {
        story: [],
        act: [],
        scene: [{ machineName: "courage", label: "Courage", valueType: "integer" }],
        beat: [],
        character: [{ machineName: "resolve", label: "Resolve", valueType: "integer" }],
      },
    } as StoryDocument;

    const state = bootstrapLiveState(document);
    const gate: GateExpression = {
      op: "eq",
      source: "attribute",
      key: "characters.alice.resolve",
      value: 4,
    };
    expect(evaluateGateExpression(gate, state)).toBe(true);
    setAttributePath(state.attributes, "characters.alice.resolve", 2);
    expect(evaluateGateExpression(gate, state)).toBe(false);
  });

  it("evaluates gates on locations attribute paths after bootstrap", () => {
    const document = {
      ...documentWithSceneCourage(0),
      libraries: {
        ...documentWithSceneCourage(0).libraries,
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
      entityAttributeDefinitions: {
        story: [],
        act: [],
        scene: [{ machineName: "courage", label: "Courage", valueType: "integer" }],
        beat: [],
        character: [],
        location: [{ machineName: "visits", label: "Visits", valueType: "integer" }],
      },
    } as StoryDocument;

    const state = bootstrapLiveState(document);
    const gate: GateExpression = {
      op: "eq",
      source: "attribute",
      key: "locations.loc_cellar.visits",
      value: 1,
    };
    expect(evaluateGateExpression(gate, state)).toBe(true);
    setAttributePath(state.attributes, "locations.loc_cellar.visits", 0);
    expect(evaluateGateExpression(gate, state)).toBe(false);
  });

  it("requires all enterGates to pass", () => {
    const state = bootstrapLiveState(documentWithSceneCourage(0));
    expect(
      evaluateEnterGates(
        [{ op: "eq", source: "flag", key: "harbor_open", value: true }],
        state,
      ),
    ).toBe(false);
    state.flags.set("harbor_open", true);
    expect(
      evaluateEnterGates(
        [{ op: "eq", source: "flag", key: "harbor_open", value: true }],
        state,
      ),
    ).toBe(true);
  });
});