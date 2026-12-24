import { readListenerApplyEffects, readSceneRules } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import type { StoryGraphDocument } from "./story-document-types.js";
import {
  addSceneRuleListener,
  addSceneRuleListenerFromHearableEvent,
  removeSceneRuleListener,
  reorderSceneRuleListeners,
  setSceneRuleApplyEffects,
  setSceneRuleStateCondition,
  updateSceneRuleListener,
} from "./story-graph-mutations.js";

function minimalSceneDoc(): StoryGraphDocument {
  const sceneId = "scene";
  const entryBeatId = "entry";
  return {
    formatVersion: 1,
    id: "story",
    title: "Story",
    version: "1.0.0",
    entry: { actId: "act", sceneId, beatId: entryBeatId },
    entityAttributeDefinitions: {
      story: [],
      act: [],
      scene: [],
      beat: [],
      character: [],
    },
    acts: [{ id: "act", title: "Act", order: 1 }],
    scenes: [
      {
        id: sceneId,
        name: "Scene",
        title: "Scene",
        entryBeatId,
        sceneRules: [],
        identity: { idOverride: false },
      },
    ],
    beats: [
      {
        id: entryBeatId,
        sceneId,
        kind: "narration",
        title: "Entry",
        body: { text: "" },
        identity: { idOverride: false },
      },
    ],
    edges: { actScene: [], sceneBeat: [] },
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
  };
}

function sceneRules(document: StoryGraphDocument) {
  return readSceneRules(document.scenes[0]!);
}

describe("scene rule graph mutations", () => {
  it("adds a beat.entered listener defaulted to the scene entry beat", () => {
    const { document, listenerId } = addSceneRuleListener(minimalSceneDoc(), "scene", {
      createId: () => "rule_1",
    });
    const listener = sceneRules(document).find((item) => item.id === listenerId);
    expect(listener?.on).toBe("beat.entered");
    expect(listener?.when).toEqual({ beatId: "entry" });
  });

  it("removes and reorders scene rule listeners", () => {
    let document = minimalSceneDoc();
    const first = addSceneRuleListener(document, "scene", { createId: () => "rule_a" });
    document = first.document;
    const second = addSceneRuleListener(document, "scene", { createId: () => "rule_b" });
    document = second.document;

    document = reorderSceneRuleListeners(document, "scene", 0, 1);
    expect(sceneRules(document).map((item) => item.id)).toEqual(["rule_b", "rule_a"]);

    document = removeSceneRuleListener(document, "scene", "rule_b");
    expect(sceneRules(document).map((item) => item.id)).toEqual(["rule_a"]);
  });

  it("updates listener event and persists state conditions", () => {
    const { document, listenerId } = addSceneRuleListener(minimalSceneDoc(), "scene", {
      createId: () => "rule_1",
    });
    const withEvent = updateSceneRuleListener(document, "scene", listenerId, {
      on: "timer.completed",
      when: {},
    });
    const listener = sceneRules(withEvent)[0]!;
    expect(listener.on).toBe("timer.completed");

    const withCondition = setSceneRuleStateCondition(withEvent, "scene", listenerId, {
      op: "eq",
      source: "flag",
      key: "armed",
      value: true,
    });
    expect(sceneRules(withCondition)[0]?.stateCondition).toEqual({
      op: "eq",
      source: "flag",
      key: "armed",
      value: true,
    });
  });

  it("persists apply effects on the scene rule and keeps other rules untouched", () => {
    let document = addSceneRuleListener(minimalSceneDoc(), "scene", {
      createId: () => "rule_a",
    }).document;
    document = addSceneRuleListener(document, "scene", { createId: () => "rule_b" }).document;

    const effects = [{ op: "set" as const, source: "flag" as const, key: "armed", value: true }];
    const next = setSceneRuleApplyEffects(document, "scene", "rule_b", effects as never);

    const [ruleA, ruleB] = sceneRules(next);
    expect(readListenerApplyEffects(ruleB!)).toEqual(effects);
    expect(readListenerApplyEffects(ruleA!)).toEqual([]);
  });

  it("clears apply effects when given an empty list", () => {
    const { document, listenerId } = addSceneRuleListener(minimalSceneDoc(), "scene", {
      createId: () => "rule_1",
    });
    const effects = [{ op: "set", key: "armed", value: true }];
    const withEffects = setSceneRuleApplyEffects(document, "scene", listenerId, effects as never);
    const cleared = setSceneRuleApplyEffects(withEffects, "scene", listenerId, []);
    expect(readListenerApplyEffects(sceneRules(cleared)[0]!)).toEqual([]);
  });

  it("adds a scene rule from a hearable catalog event with the entry beat filter", () => {
    const { document, listenerId } = addSceneRuleListenerFromHearableEvent(
      minimalSceneDoc(),
      "scene",
      "beat.ended",
      { createId: () => "rule_cat" },
    );
    expect(listenerId).toBe("rule_cat");
    const listener = sceneRules(document).find((item) => item.id === "rule_cat");
    expect(listener?.on).toBe("beat.ended");
    expect(listener?.when).toEqual({ beatId: "entry" });
  });

  it("adds a scene rule from a non-beat hearable event without a beat filter", () => {
    const { document } = addSceneRuleListenerFromHearableEvent(
      minimalSceneDoc(),
      "scene",
      "characterEnteredSet",
      { createId: () => "rule_set" },
    );
    const listener = sceneRules(document)[0];
    expect(listener?.on).toBe("characterEnteredSet");
    expect(listener?.when?.beatId).toBeUndefined();
  });
});