import type { LiveSetListener } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";

import { listenerSummaryLabel } from "./live-set-listener-inspector.js";

function minimalDocument(): StoryGraphDocument {
  const sceneId = "scene";
  const liveHubId = "live_hub";
  return {
    formatVersion: 1,
    id: "story-summary",
    title: "Summary",
    version: "1.0.0",
    entry: { actId: "act", sceneId, beatId: liveHubId },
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
        entryBeatId: liveHubId,
        identity: { idOverride: false },
      },
    ],
    beats: [
      {
        id: liveHubId,
        sceneId,
        kind: "liveSet",
        title: "Hub",
        body: { listeners: [] },
        identity: { idOverride: false },
      },
    ],
    edges: { actScene: [], sceneBeat: [], beat: [] },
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

function listenerWithCondition(on: string): LiveSetListener {
  return {
    id: "lst_1",
    on,
    stateCondition: { op: "eq", source: "flag", key: "bar_phase", value: 2 },
    graph: { nodes: [{ id: "n_evt", type: "event" }], edges: [] },
  };
}

describe("listenerSummaryLabel", () => {
  const document = minimalDocument();

  it("labels beat.entered scene rules with beat name, not This Live Set", () => {
    const beatEnteredRule: LiveSetListener = {
      id: "rule_1",
      on: "beat.entered",
      when: { beatId: "live_hub" },
      graph: { nodes: [{ id: "n_evt", type: "event" }], edges: [] },
    };
    const label = listenerSummaryLabel(
      document,
      { kind: "sceneRules" },
      beatEnteredRule,
    );
    expect(label).toMatch(/^Beat enters · Hub/);
    expect(label).not.toMatch(/This Live Set/);
  });

  it.each([
    ["timer.completed", "Timer finished"],
    ["characterEnteredSetLocation", "Character enters location"],
    ["characterEnteredSet", "Character entered set"],
    ["characterLeftSet", "Character left set"],
  ] as const)("appends state condition hint for %s", (on, base) => {
    const label = listenerSummaryLabel(
      document,
      { kind: "liveSet", liveSetBeatId: "live_hub" },
      listenerWithCondition(on),
    );
    expect(label).toBe(`${base} · story flag bar_phase equals 2`);
  });
});