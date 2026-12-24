import { describe, expect, it } from "vitest";

import type { StoryGraphDocument } from "./story-document-types.js";
import {
  findSceneIdForAttachedSet,
  playStartFocusFromIssue,
  resolveValidationBeatEditorFocus,
  resolveValidationSceneRulesFocus,
  resolveValidationFocus,
  resolveValidationFocusKind,
  sceneValidationAccordionFocus,
  validationIssueOpensConnectionEdit,
  validationIssueUsesBeatEditor,
  withValidationFocusToken,
} from "./validation-issue-focus.js";

describe("validation-issue-focus", () => {
  it("stamps a fresh token on each focus so a repeated click is distinguishable", () => {
    const focus = { beatId: "b", listenerId: "l" };
    const first = withValidationFocusToken(focus);
    const second = withValidationFocusToken(focus);
    expect(first).toMatchObject(focus);
    expect(second.token).not.toBe(first.token);
  });

  it("resolves beat and scene from a validation issue beatId", () => {
    const document: StoryGraphDocument = {
      formatVersion: 1,
      id: "story-focus",
      title: "Untitled",
      version: "1.0.0",
      entry: {
        actId: "story-focus_act_1",
        sceneId: "story-focus_scene_1",
        beatId: "story-focus_beat_1",
      },
      acts: [{ id: "story-focus_act_1", title: "Act 1", order: 1 }],
      scenes: [
        {
          id: "story-focus_scene_1",
          title: "Scene 1",
          entryBeatId: "story-focus_beat_1",
        },
        {
          id: "story-focus_scene_2",
          title: "Scene 2",
          entryBeatId: "story-focus_beat_2",
        },
      ],
      beats: [
        {
          id: "story-focus_beat_1",
          sceneId: "story-focus_scene_1",
          kind: "narration",
          title: "Entry",
          body: { text: "" },
        },
        {
          id: "story-focus_beat_2",
          sceneId: "story-focus_scene_2",
          kind: "narration",
          title: "Harbor",
          body: { text: "" },
        },
      ],
      edges: { actScene: [], sceneBeat: [], beat: [] },
      libraries: {
        characters: [],
        attributes: [],
        objects: [],
        plotElements: [],
        locations: [],
        sets: [],
        flags: [],
        assets: [],
      },
      randomEncounterAllowances: [],
    };
    const beatId = document.entry.beatId;
    const sceneId = document.entry.sceneId;

    const target = resolveValidationFocus(document, {
      code: "ORPHAN_TIMER_COMPLETION",
      message: "Timer warning",
      beatId,
    });

    expect(target).toEqual({
      beatId,
      sceneId,
      edgeId: undefined,
    });
  });

  it("resolves scene 2 beat for cross-scene validation warnings", () => {
    const document: StoryGraphDocument = {
      formatVersion: 1,
      id: "story-focus-2",
      title: "Untitled",
      version: "1.0.0",
      entry: {
        actId: "story-focus-2_act_1",
        sceneId: "story-focus-2_scene_1",
        beatId: "story-focus-2_beat_1",
      },
      acts: [{ id: "story-focus-2_act_1", title: "Act 1", order: 1 }],
      scenes: [
        {
          id: "story-focus-2_scene_1",
          title: "Scene 1",
          entryBeatId: "story-focus-2_beat_1",
        },
        {
          id: "story-focus-2_scene_2",
          title: "Scene 2",
          entryBeatId: "story-focus-2_beat_2",
        },
      ],
      beats: [
        {
          id: "story-focus-2_beat_1",
          sceneId: "story-focus-2_scene_1",
          kind: "narration",
          title: "Scene one",
          body: { text: "Hi" },
        },
        {
          id: "story-focus-2_beat_2",
          sceneId: "story-focus-2_scene_2",
          kind: "narration",
          title: "Harbor",
          body: { text: "" },
        },
      ],
      edges: { actScene: [], sceneBeat: [], beat: [] },
      libraries: {
        characters: [],
        attributes: [],
        objects: [],
        plotElements: [],
        locations: [],
        sets: [],
        flags: [],
        assets: [],
      },
      randomEncounterAllowances: [],
    };

    const target = resolveValidationFocus(document, {
      code: "EMPTY_ENTRY_BEAT_NARRATION",
      message: "Scene 2 entry beat has no narration text.",
      beatId: "story-focus-2_beat_2",
    });

    expect(target).toEqual({
      beatId: "story-focus-2_beat_2",
      sceneId: "story-focus-2_scene_2",
      edgeId: undefined,
    });
  });

  it("resolves scene-only focus for set assignment errors without beatId", () => {
    const document: StoryGraphDocument = {
      formatVersion: 1,
      id: "story-focus-sets",
      title: "Untitled",
      version: "1.0.0",
      entry: {
        actId: "story-focus-sets_act_1",
        sceneId: "story-focus-sets_scene_1",
        beatId: "story-focus-sets_beat_1",
      },
      acts: [{ id: "story-focus-sets_act_1", title: "Act 1", order: 1 }],
      scenes: [
        {
          id: "story-focus-sets_scene_1",
          title: "Scene 1",
          entryBeatId: "story-focus-sets_beat_1",
        },
        {
          id: "story-focus-sets_scene_2",
          title: "Scene 2",
          entryBeatId: "story-focus-sets_beat_2",
        },
      ],
      beats: [
        {
          id: "story-focus-sets_beat_1",
          sceneId: "story-focus-sets_scene_1",
          kind: "narration",
          title: "One",
          body: { text: "" },
        },
        {
          id: "story-focus-sets_beat_2",
          sceneId: "story-focus-sets_scene_2",
          kind: "narration",
          title: "Two",
          body: { text: "" },
        },
      ],
      edges: { actScene: [], sceneBeat: [], beat: [] },
      libraries: {
        characters: [],
        attributes: [],
        objects: [],
        plotElements: [],
        locations: [],
        sets: [],
        flags: [],
        assets: [],
      },
      randomEncounterAllowances: [],
    };

    const target = resolveValidationFocus(document, {
      code: "SCENE_NO_ATTACHED_SETS",
      message: "Scene 2 — add at least one attached set",
      sceneId: "story-focus-sets_scene_2",
    });

    expect(target).toEqual({ sceneId: "story-focus-sets_scene_2" });
    expect(target?.beatId).toBeUndefined();
  });

  it("resolves scene-only focus for orphan character assignment errors without beatId", () => {
    const document: StoryGraphDocument = {
      formatVersion: 1,
      id: "story-focus-chars",
      title: "Untitled",
      version: "1.0.0",
      entry: {
        actId: "story-focus-chars_act_1",
        sceneId: "story-focus-chars_scene_1",
        beatId: "story-focus-chars_beat_1",
      },
      acts: [{ id: "story-focus-chars_act_1", title: "Act 1", order: 1 }],
      scenes: [
        {
          id: "story-focus-chars_scene_1",
          title: "Scene 1",
          entryBeatId: "story-focus-chars_beat_1",
        },
        {
          id: "story-focus-chars_scene_2",
          title: "Scene 2",
          entryBeatId: "story-focus-chars_beat_2",
        },
      ],
      beats: [
        {
          id: "story-focus-chars_beat_1",
          sceneId: "story-focus-chars_scene_1",
          kind: "narration",
          title: "One",
          body: { text: "" },
        },
        {
          id: "story-focus-chars_beat_2",
          sceneId: "story-focus-chars_scene_2",
          kind: "narration",
          title: "Two",
          body: { text: "" },
        },
      ],
      edges: { actScene: [], sceneBeat: [], beat: [] },
      libraries: {
        characters: [],
        attributes: [],
        objects: [],
        plotElements: [],
        locations: [],
        sets: [],
        flags: [],
        assets: [],
      },
      randomEncounterAllowances: [],
    };

    const issue = {
      code: "SCENE_UNKNOWN_CHARACTER_ID",
      message: "Scene 2 — attached character missing_hero is missing from the story library",
      sceneId: "story-focus-chars_scene_2",
    };

    const target = resolveValidationFocus(document, issue);
    expect(target).toEqual({ sceneId: "story-focus-chars_scene_2" });
    expect(target?.beatId).toBeUndefined();
    expect(sceneValidationAccordionFocus(issue)).toBe("characters");
  });

  it("resolves scene Characters focus for SLOT_WITHOUT_PRESENCE with play-start ids", () => {
    const sceneId = "story-focus-slots_scene_1";
    const document: StoryGraphDocument = {
      formatVersion: 1,
      id: "story-focus-slots",
      title: "Untitled",
      version: "1.0.0",
      entry: {
        actId: "story-focus-slots_act_1",
        sceneId,
        beatId: "story-focus-slots_beat_1",
      },
      acts: [{ id: "story-focus-slots_act_1", title: "Act 1", order: 1 }],
      scenes: [
        {
          id: sceneId,
          title: "Scene 1",
          entryBeatId: "story-focus-slots_beat_1",
          attachedSetIds: ["diner_lobby"],
        },
      ],
      beats: [
        {
          id: "story-focus-slots_beat_1",
          sceneId,
          kind: "narration",
          title: "One",
          body: { text: "" },
        },
      ],
      edges: { actScene: [], sceneBeat: [], beat: [] },
      libraries: {
        characters: [],
        attributes: [],
        objects: [],
        plotElements: [],
        locations: [],
        sets: [],
        flags: [],
        assets: [],
      },
      randomEncounterAllowances: [],
    };

    const issue = {
      code: "SLOT_WITHOUT_PRESENCE",
      message: "Bob has a location without present on set",
      sceneId,
      setId: "diner_lobby",
      characterId: "bob",
      locationId: "booth_seat",
    };

    expect(resolveValidationFocusKind(issue)).toBe("scene-characters");
    expect(playStartFocusFromIssue(issue)).toEqual({
      setId: "diner_lobby",
      characterId: "bob",
    });
    expect(resolveValidationFocus(document, issue)).toEqual(
      expect.objectContaining({
        sceneId,
        setId: "diner_lobby",
        characterId: "bob",
        locationId: "booth_seat",
      }),
    );
    expect(sceneValidationAccordionFocus(issue)).toBe("characters");
  });

  it("resolves Location editor focus for DUPLICATE_LOCATION_ID on a set", () => {
    const sceneId = "story-focus-dup_scene_1";
    const document: StoryGraphDocument = {
      formatVersion: 1,
      id: "story-focus-dup",
      title: "Untitled",
      version: "1.0.0",
      entry: {
        actId: "story-focus-dup_act_1",
        sceneId,
        beatId: "story-focus-dup_beat_1",
      },
      acts: [{ id: "story-focus-dup_act_1", title: "Act 1", order: 1 }],
      scenes: [
        {
          id: sceneId,
          title: "Scene 1",
          entryBeatId: "story-focus-dup_beat_1",
          attachedSetIds: ["diner_lobby"],
        },
      ],
      beats: [
        {
          id: "story-focus-dup_beat_1",
          sceneId,
          kind: "narration",
          title: "One",
          body: { text: "" },
        },
      ],
      edges: { actScene: [], sceneBeat: [], beat: [] },
      libraries: {
        characters: [],
        attributes: [],
        objects: [],
        plotElements: [],
        locations: [],
        sets: [{ id: "diner_lobby", name: "Lobby", locations: [] }],
        flags: [],
        assets: [],
      },
      randomEncounterAllowances: [],
    };

    const issue = {
      code: "DUPLICATE_LOCATION_ID",
      message: "Duplicate booth_seat on diner_lobby",
      setId: "diner_lobby",
      locationId: "booth_seat",
    };

    expect(resolveValidationFocusKind(issue)).toBe("location-editor");
    expect(resolveValidationFocus(document, issue)).toEqual({
      sceneId,
      setId: "diner_lobby",
      locationId: "booth_seat",
    });
    expect(findSceneIdForAttachedSet(document, "diner_lobby")).toBe(sceneId);
  });

  it("resolves Location editor focus for DUPLICATE_LOCATION_ID_ACROSS_SETS", () => {
    const sceneId = "story-focus-cross_scene_1";
    const document: StoryGraphDocument = {
      formatVersion: 1,
      id: "story-focus-cross",
      title: "Untitled",
      version: "1.0.0",
      entry: {
        actId: "story-focus-cross_act_1",
        sceneId,
        beatId: "story-focus-cross_beat_1",
      },
      acts: [{ id: "story-focus-cross_act_1", title: "Act 1", order: 1 }],
      scenes: [
        {
          id: sceneId,
          title: "Scene 1",
          entryBeatId: "story-focus-cross_beat_1",
          attachedSetIds: ["diner_lobby"],
        },
      ],
      beats: [
        {
          id: "story-focus-cross_beat_1",
          sceneId,
          kind: "narration",
          title: "One",
          body: { text: "" },
        },
      ],
      edges: { actScene: [], sceneBeat: [], beat: [] },
      libraries: {
        characters: [],
        attributes: [],
        objects: [],
        plotElements: [],
        locations: [],
        sets: [{ id: "diner_lobby", name: "Lobby", locations: [] }],
        flags: [],
        assets: [],
      },
      randomEncounterAllowances: [],
    };

    const issue = {
      code: "DUPLICATE_LOCATION_ID_ACROSS_SETS",
      message: "shared_spot on multiple sets",
      setId: "diner_lobby",
      locationId: "shared_spot",
    };

    expect(resolveValidationFocusKind(issue)).toBe("location-editor");
    expect(resolveValidationFocus(document, issue)).toEqual({
      sceneId,
      setId: "diner_lobby",
      locationId: "shared_spot",
    });
  });

  it("maps DANGLING_LISTENER_FOLLOW_PATH to beat editor focus with listener id", () => {
    const hubId = "hub_live";
    const document: StoryGraphDocument = {
      formatVersion: 1,
      id: "story-ls-focus",
      title: "Untitled",
      version: "1.0.0",
      entry: {
        actId: "story-ls-focus_act_1",
        sceneId: "story-ls-focus_scene_1",
        beatId: "story-ls-focus_beat_1",
      },
      acts: [{ id: "story-ls-focus_act_1", title: "Act 1", order: 1 }],
      scenes: [
        {
          id: "story-ls-focus_scene_1",
          title: "Scene 1",
          entryBeatId: "story-ls-focus_beat_1",
        },
      ],
      beats: [
        {
          id: "story-ls-focus_beat_1",
          sceneId: "story-ls-focus_scene_1",
          kind: "narration",
          title: "Entry",
          body: { text: "Hi" },
        },
        {
          id: hubId,
          sceneId: "story-ls-focus_scene_1",
          kind: "liveSet",
          title: "Bar floor",
          body: {
            listeners: [
              {
                id: "lst_bad",
                on: "beat.entered",
                when: { beatId: hubId },
                graph: {
                  nodes: [
                    { id: "n_evt", type: "event" },
                    { id: "n_fp", type: "followPath", edgeId: "missing_edge" },
                  ],
                  edges: [],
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
        sets: [],
        flags: [],
        assets: [],
      },
      randomEncounterAllowances: [],
    };
    const issue = {
      code: "DANGLING_LISTENER_FOLLOW_PATH",
      message: "Bar floor: This follow path points to a path that no longer exists.",
      beatId: hubId,
      edgeId: "missing_edge",
      path: `beats/${hubId}/body/listeners/lst_bad`,
    };
    expect(validationIssueUsesBeatEditor(issue)).toBe(true);
    expect(resolveValidationFocusKind(issue)).toBe("beat-editor");
    expect(resolveValidationBeatEditorFocus(document, issue)).toEqual({
      beatId: hubId,
      listenerId: "lst_bad",
      followPathEdgeId: "missing_edge",
    });
  });

  it("maps APPLY_EFFECTS_ON_LIVE_SET to beat editor focus with listener id", () => {
    const hubId = "hub_live";
    const document: StoryGraphDocument = {
      formatVersion: 1,
      id: "story-ls-apply-focus",
      title: "Untitled",
      version: "1.0.0",
      entry: {
        actId: "story-ls-apply-focus_act_1",
        sceneId: "story-ls-apply-focus_scene_1",
        beatId: hubId,
      },
      acts: [{ id: "story-ls-apply-focus_act_1", title: "Act 1", order: 1 }],
      scenes: [
        {
          id: "story-ls-apply-focus_scene_1",
          title: "Scene 1",
          entryBeatId: hubId,
        },
      ],
      beats: [
        {
          id: hubId,
          sceneId: "story-ls-apply-focus_scene_1",
          kind: "liveSet",
          title: "Hub",
          body: {
            listeners: [
              {
                id: "lst_apply",
                on: "beat.entered",
                when: { beatId: hubId },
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
    };
    const issue = {
      code: "APPLY_EFFECTS_ON_LIVE_SET",
      message:
        "Live Set follow-path listeners cannot apply effects — use Scene rules for scene-wide effects or Beat listeners on this Live Set.",
      beatId: hubId,
      path: `beats/${hubId}/body/listeners/lst_apply`,
    };
    expect(validationIssueUsesBeatEditor(issue)).toBe(true);
    expect(resolveValidationFocusKind(issue)).toBe("beat-editor");
    expect(resolveValidationBeatEditorFocus(document, issue)).toEqual({
      beatId: hubId,
      listenerId: "lst_apply",
    });
  });

  it("maps TIMER_INVALID_DURATION to timer center field focus", () => {
    const beatId = "story_timer_beat";
    const document: StoryGraphDocument = {
      formatVersion: 1,
      id: "story-timer-focus",
      title: "Untitled",
      version: "1.0.0",
      entry: {
        actId: "story-timer-focus_act_1",
        sceneId: "story-timer-focus_scene_1",
        beatId,
      },
      acts: [{ id: "story-timer-focus_act_1", title: "Act 1", order: 1 }],
      scenes: [
        {
          id: "story-timer-focus_scene_1",
          title: "Scene 1",
          entryBeatId: beatId,
        },
      ],
      beats: [
        {
          id: beatId,
          sceneId: "story-timer-focus_scene_1",
          kind: "timer",
          title: "Timer",
          body: {},
        },
      ],
      edges: { actScene: [], sceneBeat: [], beat: [] },
      libraries: {
        characters: [],
        attributes: [],
        objects: [],
        plotElements: [],
        locations: [],
        sets: [],
        flags: [],
        assets: [],
      },
      randomEncounterAllowances: [],
    };
    const issue = {
      code: "TIMER_INVALID_DURATION",
      message: "Timer beat is missing a valid duration.",
      beatId,
    };
    expect(resolveValidationBeatEditorFocus(document, issue)).toEqual({
      beatId,
      centerField: "timer-duration",
    });
  });

  it("resolves scene rule listener id from FOLLOW_PATH_ON_SCENE_RULE paths", () => {
    // Exact shape emitted by api `validateSceneRulesHosts`.
    const issue = {
      code: "FOLLOW_PATH_ON_SCENE_RULE",
      message:
        "Scene rules can only apply effects — move follow-path listeners to a Live Set beat.",
      path: "scenes/scene_1/sceneRules/rule_bad",
      sceneId: "scene_1",
    };
    expect(resolveValidationSceneRulesFocus(issue)).toEqual({
      sceneId: "scene_1",
      listenerId: "rule_bad",
    });
  });

  it("resolves scene rule focus from INVALID_RELATIVE_EFFECT_TARGET apply-effects issues", () => {
    // Exact shape emitted by api `validateEffectOpsAgainstAttributeDefs`.
    const issue = {
      code: "INVALID_RELATIVE_EFFECT_TARGET",
      message: "bad target",
      path: "scenes/scene_1/sceneRules/rule_bad/applyEffects",
      sceneId: "scene_1",
    };
    expect(resolveValidationSceneRulesFocus(issue)).toEqual({
      sceneId: "scene_1",
      listenerId: "rule_bad",
    });
  });

  it("resolves beat listener focus from FOLLOW_PATH_ON_BEAT_LISTENER paths", () => {
    // Exact shape emitted by api `validateBeatListenersHosts`.
    const issue = {
      code: "FOLLOW_PATH_ON_BEAT_LISTENER",
      message: "Beat listeners cannot include follow path nodes.",
      path: "beats/narr/beatListeners/bl_b",
      beatId: "narr",
    };
    expect(resolveValidationBeatEditorFocus(
      {
        formatVersion: 1,
        id: "s",
        title: "S",
        version: "1.0.0",
        entry: { actId: "act", sceneId: "scene", beatId: "narr" },
        acts: [{ id: "act", title: "Act", order: 1 }],
        scenes: [{ id: "scene", title: "Scene", entryBeatId: "narr" }],
        beats: [
          {
            id: "narr",
            sceneId: "scene",
            kind: "narration",
            title: "N",
            body: { text: "x" },
            beatListeners: [
              {
                id: "bl_b",
                on: "beat.entered",
                graph: { nodes: [{ id: "n", type: "followPath", edgeId: "e" }], edges: [] },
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
          sets: [],
          flags: [],
          assets: [],
        },
        randomEncounterAllowances: [],
      },
      issue,
    )).toEqual({ beatId: "narr", listenerId: "bl_b" });
  });

  it("resolves beat listener focus from INVALID_RELATIVE_EFFECT_TARGET on beatListeners apply", () => {
    // Exact shape emitted by api `validateEffectOpsAgainstAttributeDefs`.
    const issue = {
      code: "INVALID_RELATIVE_EFFECT_TARGET",
      message: "bad target",
      path: "beats/narr/beatListeners/bl_b/applyEffects",
      beatId: "narr",
    };
    expect(validationIssueUsesBeatEditor(issue)).toBe(true);
    expect(resolveValidationBeatEditorFocus(
      {
        formatVersion: 1,
        id: "s",
        title: "S",
        version: "1.0.0",
        entry: { actId: "act", sceneId: "scene", beatId: "narr" },
        acts: [{ id: "act", title: "Act", order: 1 }],
        scenes: [{ id: "scene", title: "Scene", entryBeatId: "narr" }],
        beats: [{ id: "narr", sceneId: "scene", kind: "narration", title: "N", body: { text: "x" } }],
        edges: { actScene: [], sceneBeat: [], beat: [] },
        libraries: {
          characters: [],
          attributes: [],
          objects: [],
          plotElements: [],
          locations: [],
          sets: [],
          flags: [],
          assets: [],
        },
        randomEncounterAllowances: [],
      },
      issue,
    )).toEqual({ beatId: "narr", listenerId: "bl_b" });
  });

  it("keeps edge INVALID_RELATIVE_EFFECT_TARGET on beat graph focus, not beat editor", () => {
    const issue = {
      code: "INVALID_RELATIVE_EFFECT_TARGET",
      message: "bad edge effect",
      path: "edges/beat/edge_a/effects",
      beatId: "narr",
      edgeId: "edge_a",
    };
    expect(validationIssueUsesBeatEditor(issue)).toBe(false);
    expect(resolveValidationFocusKind(issue)).toBe("beat");
  });

  it("flags gate overlap and traversal issues for Connection Edit focus", () => {
    expect(
      validationIssueOpensConnectionEdit({
        code: "AMBIGUOUS_GATE_OVERLAP",
        edgeId: "path_a",
      }),
    ).toBe(true);
    expect(
      validationIssueOpensConnectionEdit({
        code: "AMBIGUOUS_BEAT_TRAVERSAL",
        edgeId: "path_ungated",
      }),
    ).toBe(true);
    expect(
      validationIssueOpensConnectionEdit({
        code: "AMBIGUOUS_BEAT_TRAVERSAL",
      }),
    ).toBe(false);
  });

  it("routes beat-scoped DANGLING_LOCATION_ON_SET to beat focus", () => {
    const issue = {
      code: "DANGLING_LOCATION_ON_SET",
      message: "Cut override missing location",
      beatId: "cut_beat",
      sceneId: "scene_1",
      setId: "booth",
      characterId: "alice",
      locationId: "window",
    };
    expect(resolveValidationFocusKind(issue)).toBe("beat");
    expect(playStartFocusFromIssue(issue)).toBeUndefined();
  });
});