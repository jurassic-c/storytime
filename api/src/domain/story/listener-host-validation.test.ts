import { parseStoryDocument, type StoryDocument } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import {
  validateApplyEffectsOnLiveSet,
  validateBeatListenersHosts,
  validateSceneRulesHosts,
} from "./listener-host-validation.js";
import { storyValidationService } from "./story-validation-service.js";

function sceneRulesDocument(sceneRules: StoryDocument["scenes"][number]["sceneRules"]): StoryDocument {
  return parseStoryDocument({
    formatVersion: 1,
    id: "story_scene_rules",
    title: "Scene rules",
    version: "1.0.0",
    entry: { actId: "act", sceneId: "scene", beatId: "entry" },
    acts: [{ id: "act", name: "Act" }],
    scenes: [
      {
        id: "scene",
        name: "Scene",
        entryBeatId: "entry",
        sceneRules: sceneRules ?? [],
      },
    ],
    beats: [
      { id: "entry", sceneId: "scene", kind: "narration", name: "Entry", body: { text: "Hi" } },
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
  });
}

describe("validateBeatListenersHosts", () => {
  it("reports FOLLOW_PATH_ON_BEAT_LISTENER when a beat listener has followPath", () => {
    const document = parseStoryDocument({
      formatVersion: 1,
      id: "story_bl_host",
      title: "Beat listeners",
      version: "1.0.0",
      entry: { actId: "act", sceneId: "scene", beatId: "move" },
      acts: [{ id: "act", name: "Act" }],
      scenes: [{ id: "scene", name: "Scene", entryBeatId: "move" }],
      beats: [
        {
          id: "move",
          sceneId: "scene",
          kind: "moveCharacter",
          body: { steps: [] },
          beatListeners: [
            {
              id: "bl_1",
              on: "beat.entered",
              when: { beatId: "move" },
              graph: {
                nodes: [
                  { id: "n_evt", type: "event" },
                  { id: "n_fp", type: "followPath", edgeId: "edge_x" },
                ],
                edges: [{ id: "e1", source: "n_evt", target: "n_fp" }],
              },
            },
          ],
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
    });
    const issues = validateBeatListenersHosts(document);
    expect(issues).toEqual([
      expect.objectContaining({
        code: "FOLLOW_PATH_ON_BEAT_LISTENER",
        beatId: "move",
        path: "beats/move/beatListeners/bl_1",
      }),
    ]);
  });
});

describe("validateSceneRulesHosts", () => {
  it("reports FOLLOW_PATH_ON_SCENE_RULE when a scene rule has followPath", () => {
    const document = sceneRulesDocument([
      {
        id: "rule_1",
        on: "beat.entered",
        when: { beatId: "entry" },
        graph: {
          nodes: [
            { id: "n_evt", type: "event" },
            { id: "n_fp", type: "followPath", edgeId: "edge_missing" },
          ],
          edges: [{ id: "e1", source: "n_evt", target: "n_fp" }],
        },
      },
    ]);
    const issues = validateSceneRulesHosts(document);
    expect(issues).toEqual([
      expect.objectContaining({
        code: "FOLLOW_PATH_ON_SCENE_RULE",
        sceneId: "scene",
        path: "scenes/scene/sceneRules/rule_1",
      }),
    ]);
  });

  it("accepts apply-only scene rules", () => {
    const document = sceneRulesDocument([
      {
        id: "rule_apply",
        on: "beat.entered",
        when: { beatId: "entry" },
        graph: {
          nodes: [
            { id: "n_evt", type: "event" },
            {
              id: "n_apply",
              type: "applyEffects",
              effects: [{ op: "setFlag", key: "ok", value: true }],
            },
          ],
          edges: [{ id: "e1", source: "n_evt", target: "n_apply" }],
        },
      },
    ]);
    expect(validateSceneRulesHosts(document)).toHaveLength(0);
  });
});

describe("validateApplyEffectsOnLiveSet", () => {
  it("errors when a Live Set listener graph applies effects", () => {
    const document = parseStoryDocument({
      formatVersion: 1,
      id: "story_ls_apply",
      title: "Live Set apply",
      version: "1.0.0",
      entry: { actId: "act", sceneId: "scene", beatId: "hub" },
      acts: [{ id: "act", name: "Act" }],
      scenes: [{ id: "scene", name: "Scene", entryBeatId: "hub" }],
      beats: [
        {
          id: "hub",
          sceneId: "scene",
          kind: "liveSet",
          body: {
            listeners: [
              {
                id: "lst_1",
                on: "beat.entered",
                when: { beatId: "hub" },
                graph: {
                  nodes: [
                    { id: "n_evt", type: "event" },
                    {
                      id: "n_apply",
                      type: "applyEffects",
                      effects: [{ op: "setFlag", key: "x", value: true }],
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
    expect(validateApplyEffectsOnLiveSet(document)).toEqual([
      expect.objectContaining({
        code: "APPLY_EFFECTS_ON_LIVE_SET",
        beatId: "hub",
        path: "beats/hub/body/listeners/lst_1",
      }),
    ]);
  });

  it("accepts follow-only Live Set listeners", () => {
    const document = parseStoryDocument({
      formatVersion: 1,
      id: "story_ls_follow",
      title: "Follow",
      version: "1.0.0",
      entry: { actId: "act", sceneId: "scene", beatId: "hub" },
      acts: [{ id: "act", name: "Act" }],
      scenes: [{ id: "scene", name: "Scene", entryBeatId: "hub" }],
      beats: [
        {
          id: "hub",
          sceneId: "scene",
          kind: "liveSet",
          body: {
            listeners: [
              {
                id: "lst_fp",
                on: "beat.entered",
                when: { beatId: "hub" },
                graph: {
                  nodes: [
                    { id: "n_evt", type: "event" },
                    { id: "n_fp", type: "followPath", edgeId: "edge_out" },
                  ],
                  edges: [{ id: "e1", source: "n_evt", target: "n_fp" }],
                },
              },
            ],
          },
        },
      ],
      edges: {
        actScene: [],
        sceneBeat: [],
        beat: [{ id: "edge_out", fromBeatId: "hub", toBeatId: "hub" }],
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
    expect(validateApplyEffectsOnLiveSet(document)).toHaveLength(0);
  });
});

describe("storyValidationService APPLY_EFFECTS_ON_LIVE_SET", () => {
  it("surfaces Live Set apply effects with body/listeners validation path", () => {
    const document = parseStoryDocument({
      formatVersion: 1,
      id: "story_ls_apply_svc",
      title: "Apply",
      version: "1.0.0",
      entry: { actId: "act", sceneId: "scene", beatId: "hub" },
      acts: [{ id: "act", name: "Act" }],
      scenes: [{ id: "scene", name: "Scene", entryBeatId: "hub" }],
      beats: [
        {
          id: "hub",
          sceneId: "scene",
          kind: "liveSet",
          title: "Hub",
          body: {
            listeners: [
              {
                id: "lst_1",
                on: "beat.entered",
                when: { beatId: "hub" },
                graph: {
                  nodes: [
                    { id: "n_evt", type: "event" },
                    {
                      id: "n_apply",
                      type: "applyEffects",
                      effects: [{ op: "setFlag", key: "x", value: true }],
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
    const result = storyValidationService.validate(document);
    expect(result.errors).toContainEqual(
      expect.objectContaining({
        code: "APPLY_EFFECTS_ON_LIVE_SET",
        beatId: "hub",
        path: "beats/hub/body/listeners/lst_1",
      }),
    );
  });
});