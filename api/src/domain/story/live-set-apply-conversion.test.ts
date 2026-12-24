import {
  convertLiveSetApplyToSceneRules,
  createCompleteLiveSetBeatsMigrationStamp,
  createEmptyLiveSetApplyConversionSummary,
  readListenerApplyEffects,
  readListenerFollowPathEdgeId,
  readListenerStateCondition,
  readLiveSetBody,
  readSceneRules,
  type LiveSetApplyConversionSummary,
  type LiveSetListener,
  type StoryDocument,
} from "@storytime/schema";
import { describe, expect, it } from "vitest";

function convertedHubDoc(
  overrides: {
    sceneRules?: StoryDocument["scenes"][0]["sceneRules"];
    liveSetListeners?: LiveSetListener[];
    extraLiveSet?: { id: string; listeners: LiveSetListener[] };
    extraBeats?: StoryDocument["beats"];
    sceneId?: string;
  } = {},
): StoryDocument {
  const storyId = "story_conv";
  const sceneId = overrides.sceneId ?? "scene_1";
  const entryBeatId = "beat_1";
  const doc: StoryDocument = {
    formatVersion: 1,
    id: storyId,
    title: "Convert test",
    version: "1.0.0",
    entry: { actId: "act_1", sceneId, beatId: entryBeatId },
    acts: [{ id: "act_1", name: "Act" }],
    scenes: [
      {
        id: sceneId,
        name: "Scene",
        entryBeatId,
        attachedSetIds: [],
        attachedCharacterIds: [],
        sceneRules: overrides.sceneRules ?? [],
      },
    ],
    beats: [
      {
        id: entryBeatId,
        sceneId,
        kind: "narration",
        title: "Start",
        beatListeners: [],
        body: { text: "Hi", showContinue: true },
      },
      {
        id: "hub_a",
        sceneId,
        kind: "liveSet",
        title: "Hub A",
        beatListeners: [],
        body: { listeners: overrides.liveSetListeners ?? [] },
      },
      ...(overrides.extraBeats ?? []),
    ],
    edges: {
      actScene: [],
      sceneBeat: [],
      beat: [],
    },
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
    entityAttributeDefinitions: {
      story: [],
      act: [],
      scene: [],
      beat: [],
      character: [],
      location: [],
    },
    randomEncounterAllowances: [],
    authoringMeta: {
      liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
        "2026-01-01T00:00:00.000Z",
      ),
    },
  };
  if (overrides.extraLiveSet) {
    doc.beats.push({
      id: overrides.extraLiveSet.id,
      sceneId,
      kind: "liveSet",
      title: "Hub B",
      beatListeners: [],
      body: { listeners: overrides.extraLiveSet.listeners },
    });
  }
  return doc;
}

function applyOnlyListener(id: string, key = "flag_a"): LiveSetListener {
  return {
    id,
    on: "beat.entered",
    when: { beatId: "beat_1" },
    graph: {
      nodes: [
        { id: `${id}_event`, type: "event" },
        {
          id: `${id}_apply`,
          type: "applyEffects",
          effects: [{ op: "setFlag", key, value: true }],
        },
      ],
      edges: [
        {
          id: `${id}_edge_evt_apply`,
          source: `${id}_event`,
          target: `${id}_apply`,
        },
      ],
    },
  };
}

function mixedListener(id: string, edgeId: string): LiveSetListener {
  return {
    id,
    on: "beat.entered",
    when: { beatId: "beat_1" },
    graph: {
      nodes: [
        { id: `${id}_event`, type: "event" },
        {
          id: `${id}_apply`,
          type: "applyEffects",
          effects: [{ op: "setFlag", key: "mixed_flag", value: true }],
        },
        { id: `${id}_follow`, type: "followPath", edgeId },
      ],
      edges: [
        { id: `${id}_e1`, source: `${id}_event`, target: `${id}_apply` },
        { id: `${id}_e2`, source: `${id}_event`, target: `${id}_follow` },
      ],
    },
  };
}

function chainedMixedListener(id: string, edgeId: string): LiveSetListener {
  return {
    id,
    on: "beat.entered",
    when: { beatId: "beat_1" },
    stateCondition: { op: "eq", source: "flag", key: "armed", value: true },
    graph: {
      nodes: [
        { id: `${id}_event`, type: "event" },
        {
          id: `${id}_cond`,
          type: "stateCondition",
          condition: { op: "eq", source: "flag", key: "armed", value: true },
        },
        {
          id: `${id}_apply`,
          type: "applyEffects",
          effects: [{ op: "setFlag", key: "chain_flag", value: true }],
        },
        { id: `${id}_follow`, type: "followPath", edgeId },
      ],
      edges: [
        { id: `${id}_e_evt_cond`, source: `${id}_event`, target: `${id}_cond` },
        { id: `${id}_e_cond_apply`, source: `${id}_cond`, target: `${id}_apply` },
        { id: `${id}_e_apply_follow`, source: `${id}_apply`, target: `${id}_follow` },
      ],
    },
  };
}

function expectUnchanged(
  doc: StoryDocument,
  result: ReturnType<typeof convertLiveSetApplyToSceneRules>,
) {
  expect(result.changed).toBe(false);
  expect(result.document).toBe(doc);
  expect(result.summary).toEqual(createEmptyLiveSetApplyConversionSummary());
}

describe("convertLiveSetApplyToSceneRules", () => {
  it("moves apply-only listener to sceneRules and removes it from the Live Set", () => {
    const doc = convertedHubDoc({ liveSetListeners: [applyOnlyListener("lst_apply")] });
    const { document, summary, changed } = convertLiveSetApplyToSceneRules(doc);

    expect(changed).toBe(true);
    expect(summary.sceneRulesCreated).toBe(1);
    expect(summary.listenersMoved).toBe(1);
    expect(summary.liveSetsLeftEmpty).toBe(1);
    expect(readSceneRules(document.scenes[0]!)).toHaveLength(1);
    expect(readSceneRules(document.scenes[0]!)[0]!.id).toBe("lst_apply");
    expect(readListenerApplyEffects(readSceneRules(document.scenes[0]!)[0]!)).toHaveLength(1);

    const hub = document.beats.find((b) => b.id === "hub_a")!;
    expect(readLiveSetBody(hub).listeners).toHaveLength(0);
  });

  it("splits mixed listener into scene rule (apply) and follow-only Live Set row", () => {
    const doc = convertedHubDoc({
      liveSetListeners: [mixedListener("lst_mix", "edge_x")],
    });
    const { document, summary } = convertLiveSetApplyToSceneRules(doc);

    expect(summary.listenersSplit).toEqual([
      { fromId: "lst_mix", sceneRuleId: "lst_mix", followListenerId: "lst_mix__follow" },
    ]);
    expect(summary.sceneRulesCreated).toBe(1);

    const rules = readSceneRules(document.scenes[0]!);
    expect(rules).toHaveLength(1);
    expect(readListenerApplyEffects(rules[0]!)).toHaveLength(1);
    expect(readListenerFollowPathEdgeId(rules[0]!)).toBeNull();

    const hub = document.beats.find((b) => b.id === "hub_a")!;
    const remaining = readLiveSetBody(hub).listeners;
    expect(remaining).toHaveLength(1);
    expect(remaining[0]!.id).toBe("lst_mix__follow");
    expect(readListenerApplyEffects(remaining[0]!)).toHaveLength(0);
    expect(readListenerFollowPathEdgeId(remaining[0]!)).toBe("edge_x");
    expect(remaining[0]!.graph?.nodes.map((node) => node.id)).toEqual([
      "lst_mix__follow_event",
      "lst_mix__follow_follow",
    ]);
    expect(remaining[0]!.graph?.edges).toEqual([
      expect.objectContaining({
        source: "lst_mix__follow_event",
        target: "lst_mix__follow_follow",
      }),
    ]);
  });

  it("keeps follow path connected through stateCondition when apply is removed from a chain", () => {
    const doc = convertedHubDoc({
      liveSetListeners: [chainedMixedListener("lst_chain", "edge_chain")],
    });
    const { document, summary } = convertLiveSetApplyToSceneRules(doc);

    expect(summary.listenersSplit).toHaveLength(1);
    const rules = readSceneRules(document.scenes[0]!);
    expect(readListenerStateCondition(rules[0]!)).toEqual({
      op: "eq",
      source: "flag",
      key: "armed",
      value: true,
    });

    const follow = readLiveSetBody(document.beats.find((b) => b.id === "hub_a")!).listeners[0]!;
    expect(readListenerStateCondition(follow)).toEqual({
      op: "eq",
      source: "flag",
      key: "armed",
      value: true,
    });
    expect(follow.graph?.edges).toEqual([
      expect.objectContaining({
        source: "lst_chain__follow_event",
        target: "lst_chain__follow_cond",
      }),
      expect.objectContaining({
        source: "lst_chain__follow_cond",
        target: "lst_chain__follow_follow",
      }),
    ]);
  });

  it("preserves authored sceneRules first and appends converted rules in Live Set slot order", () => {
    const authored = applyOnlyListener("authored_rule", "authored_key");
    const doc = convertedHubDoc({
      sceneRules: [authored],
      liveSetListeners: [applyOnlyListener("hub_a_1", "a_key")],
      extraLiveSet: {
        id: "hub_b",
        listeners: [applyOnlyListener("hub_b_1", "b_key")],
      },
    });
    const { document, summary } = convertLiveSetApplyToSceneRules(doc);

    expect(summary.sceneRulesCreated).toBe(2);
    const rules = readSceneRules(document.scenes[0]!);
    expect(rules.map((r) => r.id)).toEqual(["authored_rule", "hub_a_1", "hub_b_1"]);
    expect(readListenerApplyEffects(rules[0]!)[0]!.key).toBe("authored_key");
  });

  it("renames scene rule id on collision with authored rule and rewrites graph ids", () => {
    const doc = convertedHubDoc({
      sceneRules: [applyOnlyListener("lst_dup", "keep")],
      liveSetListeners: [applyOnlyListener("lst_dup", "migrated")],
    });
    const { document, summary } = convertLiveSetApplyToSceneRules(doc);

    expect(summary.listenersRenamed).toEqual([{ from: "lst_dup", to: "lst_dup__migrated" }]);
    const rules = readSceneRules(document.scenes[0]!);
    expect(rules.map((r) => r.id)).toEqual(["lst_dup", "lst_dup__migrated"]);
    const renamed = rules[1]!;
    expect(renamed.graph?.nodes.map((n) => n.id)).toEqual([
      "lst_dup__migrated_event",
      "lst_dup__migrated_apply",
    ]);
    expect(renamed.graph?.edges[0]).toEqual(
      expect.objectContaining({
        source: "lst_dup__migrated_event",
        target: "lst_dup__migrated_apply",
      }),
    );
  });

  it("uses __migrated_2 when __migrated is taken", () => {
    const doc = convertedHubDoc({
      sceneRules: [
        applyOnlyListener("lst_dup", "authored"),
        applyOnlyListener("lst_dup__migrated", "first_mig"),
      ],
      liveSetListeners: [applyOnlyListener("lst_dup", "second_mig")],
    });
    const { summary } = convertLiveSetApplyToSceneRules(doc);
    expect(summary.listenersRenamed).toEqual([{ from: "lst_dup", to: "lst_dup__migrated_2" }]);
  });

  it("renames when desired id collides with a beat listener id", () => {
    const doc = convertedHubDoc({
      liveSetListeners: [applyOnlyListener("bl_collision", "from_live_set")],
      extraBeats: [
        {
          id: "narr_with_bl",
          sceneId: "scene_1",
          kind: "narration",
          title: "Other",
          beatListeners: [applyOnlyListener("bl_collision", "beat_local")],
          body: { text: "x" },
        },
      ],
    });
    const { summary, document } = convertLiveSetApplyToSceneRules(doc);
    expect(summary.listenersRenamed).toEqual([
      { from: "bl_collision", to: "bl_collision__migrated" },
    ]);
    expect(readSceneRules(document.scenes[0]!).map((rule) => rule.id)).toEqual([
      "bl_collision__migrated",
    ]);
  });

  it("renames the second converted listener when two Live Sets share the same listener id", () => {
    const doc = convertedHubDoc({
      liveSetListeners: [applyOnlyListener("shared_id", "first")],
      extraLiveSet: {
        id: "hub_b",
        listeners: [applyOnlyListener("shared_id", "second")],
      },
    });
    const { summary, document } = convertLiveSetApplyToSceneRules(doc);
    expect(summary.listenersRenamed).toEqual([
      { from: "shared_id", to: "shared_id__migrated" },
    ]);
    expect(readSceneRules(document.scenes[0]!).map((rule) => rule.id)).toEqual([
      "shared_id",
      "shared_id__migrated",
    ]);
  });

  it("rewrites graph ids when a renamed mixed listener is split", () => {
    const doc = convertedHubDoc({
      sceneRules: [mixedListener("lst_dup", "edge_authored")],
      liveSetListeners: [mixedListener("lst_dup", "edge_live")],
    });
    const { document, summary } = convertLiveSetApplyToSceneRules(doc);
    expect(summary.listenersRenamed).toEqual([{ from: "lst_dup", to: "lst_dup__migrated" }]);
    expect(summary.listenersSplit).toEqual([
      {
        fromId: "lst_dup",
        sceneRuleId: "lst_dup__migrated",
        followListenerId: "lst_dup__follow",
      },
    ]);
    const rule = readSceneRules(document.scenes[0]!).find((item) => item.id === "lst_dup__migrated")!;
    expect(rule.graph?.nodes.some((node) => node.type === "applyEffects")).toBe(true);
    const follow = readLiveSetBody(document.beats.find((b) => b.id === "hub_a")!).listeners[0]!;
    expect(follow.id).toBe("lst_dup__follow");
    expect(follow.graph?.nodes.map((node) => node.id)).toContain("lst_dup__follow_follow");
  });

  it("does not wipe listeners on an unparseable Live Set sibling when another hub converts", () => {
    const rawBody = { listeners: "not-an-array" };
    const doc = convertedHubDoc({
      liveSetListeners: [applyOnlyListener("lst_ok", "ok")],
      extraLiveSet: {
        id: "hub_bad",
        listeners: [],
      },
    });
    const badHub = doc.beats.find((beat) => beat.id === "hub_bad")!;
    badHub.body = rawBody;

    const { document, summary } = convertLiveSetApplyToSceneRules(doc);
    expect(summary.liveSetsSkippedUnparseable).toBe(1);
    expect(document.beats.find((beat) => beat.id === "hub_bad")!.body).toEqual(rawBody);
  });

  it("is idempotent when no Live Set apply rows remain", () => {
    const doc = convertedHubDoc({ liveSetListeners: [applyOnlyListener("lst_1")] });
    const once = convertLiveSetApplyToSceneRules(doc);
    const twice = convertLiveSetApplyToSceneRules(once.document);
    expectUnchanged(once.document, twice);
  });

  it("returns unchanged document when there is nothing to convert", () => {
    const doc = convertedHubDoc({
      liveSetListeners: [
        {
          id: "follow_only",
          on: "beat.entered",
          when: { beatId: "beat_1" },
          graph: {
            nodes: [
              { id: "follow_only_event", type: "event" },
              { id: "follow_only_fp", type: "followPath", edgeId: "edge_1" },
            ],
            edges: [{ id: "e1", source: "follow_only_event", target: "follow_only_fp" }],
          },
        },
      ],
    });
    expectUnchanged(doc, convertLiveSetApplyToSceneRules(doc));
  });

  it("returns fresh summary objects for no-ops", () => {
    const doc = convertedHubDoc({ liveSetListeners: [] });
    const first = convertLiveSetApplyToSceneRules(doc);
    const second = convertLiveSetApplyToSceneRules(doc);
    expect(first.summary).not.toBe(second.summary);
    expect(first.summary.listenersRenamed).not.toBe(second.summary.listenersRenamed);
    first.summary.listenersRenamed.push({ from: "x", to: "y" });
    expect(second.summary.listenersRenamed).toHaveLength(0);
  });

  it("exposes summary counts for a mixed conversion", () => {
    const doc = convertedHubDoc({
      liveSetListeners: [mixedListener("lst_m", "e")],
    });
    const { summary } = convertLiveSetApplyToSceneRules(doc);
    expect(summary).toEqual({
      sceneRulesCreated: 1,
      listenersMoved: 0,
      listenersSplit: [
        { fromId: "lst_m", sceneRuleId: "lst_m", followListenerId: "lst_m__follow" },
      ],
      listenersRenamed: [],
      liveSetsSkippedUnparseable: 0,
      liveSetsLeftEmpty: 0,
    } satisfies LiveSetApplyConversionSummary);
  });
});