import {
  createCompleteLiveSetBeatsMigrationStamp,
  type StoryDocument,
} from "@storytime/schema";
import { describe, expect, it, vi } from "vitest";

import { StoryPlaySession } from "./story-play-session.js";

function liveSetStageDocument(): StoryDocument {
  const storyId = "story_stage_actions";
  const actId = `${storyId}_act`;
  const sceneId = `${storyId}_scene`;
  const hubId = `${storyId}_hub`;
  const narrationId = `${storyId}_narration`;
  const setId = "bar_floor";
  const boothA = "booth_a";
  const boothB = "booth_b";

  return {
    formatVersion: 1,
    id: storyId,
    title: "Stage actions",
    version: "1.0.0",
    entry: { actId, sceneId, beatId: hubId },
    acts: [{ id: actId, title: "Act 1 — The bar", order: 1 }],
    scenes: [
      {
        id: sceneId,
        title: "The bar",
        entryBeatId: hubId,
        attachedSetIds: [setId],
        activeSetId: setId,
        attachedCharacterIds: ["alice", "bob"],
        characterSetPlayStart: {
          alice: { [setId]: { present: true, locationId: boothA } },
          bob: { [setId]: { present: false } },
        },
      },
    ],
    beats: [
      {
        id: hubId,
        sceneId,
        kind: "liveSet",
        title: "Bar floor (live)",
        attributeValues: { client_npc_mode: "hub_rotate_targets" },
        body: { listeners: [] },
      },
      {
        id: narrationId,
        sceneId,
        kind: "narration",
        title: "After hub",
        body: { text: "Left the hub.", showContinue: true },
      },
    ],
    edges: {
      actScene: [{ id: `${storyId}_as`, fromActId: actId, toSceneId: sceneId }],
      sceneBeat: [{ id: `${storyId}_sb`, fromSceneId: sceneId, toBeatId: hubId }],
      beat: [{ id: `${storyId}_edge`, fromBeatId: hubId, toBeatId: narrationId }],
    },
    libraries: {
      characters: [
        { id: "alice", name: "Alice" },
        { id: "bob", name: "Bob" },
      ],
      sets: [
        {
          id: setId,
          name: "Bar floor",
          locations: [
            { id: boothA, name: "Booth A" },
            { id: boothB, name: "Booth B" },
          ],
        },
      ],
      attributes: [],
      objects: [],
      plotElements: [],
      locations: [],
      flags: [{ key: "location_fired", initial: false }],
      assets: [],
    },
    randomEncounterAllowances: [],
    authoringMeta: {
      liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
        "2026-01-01T00:00:00.000Z",
      ),
    },
  };
}

function barHubPhasePlayDocument(): StoryDocument {
  const storyId = "story_bar_hub";
  const root = storyId;
  const actId = `${root}_act`;
  const sceneId = `${root}_scene`;
  const hubId = `${root}_bar_live`;
  const chainId = `${root}_story_chain`;
  const welcomeId = `${root}_welcome_back`;
  const setId = "set_bar";
  const boothA = "booth_a";
  const boothB = "booth_b";

  const barPhaseCondition = {
    op: "not" as const,
    gate: { op: "eq" as const, source: "flag" as const, key: "bar_phase", value: 2 },
  };

  return {
    formatVersion: 1,
    id: storyId,
    title: "Bar hub",
    version: "1.0.0",
    entry: { actId, sceneId, beatId: hubId },
    acts: [{ id: actId, title: "Act 1", order: 1 }],
    scenes: [
      {
        id: sceneId,
        title: "Scene entry",
        entryBeatId: hubId,
        attachedSetIds: [setId],
        activeSetId: setId,
        attachedCharacterIds: ["alice", "bob"],
        characterSetPlayStart: {
          alice: { [setId]: { present: true, locationId: boothB } },
          bob: { [setId]: { present: false } },
        },
      },
    ],
    beats: [
      {
        id: hubId,
        sceneId,
        kind: "liveSet",
        title: "Bar floor (live)",
        attributeValues: { client_npc_mode: "hub_rotate_targets" },
        body: {
          listeners: [
            {
              id: `${root}_lst_chain`,
              on: "characterEnteredSetLocation",
              when: { characterId: "alice", setId, locationId: boothA },
              stateCondition: barPhaseCondition,
              graph: {
                nodes: [
                  { id: "n_evt", type: "event" },
                  { id: "n_cond", type: "stateCondition", condition: barPhaseCondition },
                  { id: "n_fp", type: "followPath", edgeId: `${root}_edge_hub_chain` },
                  {
                    id: "n_fx",
                    type: "applyEffects",
                    effects: [
                      { op: "setFlag", key: "bar_phase", value: 2 },
                      { op: "setFlag", key: "chain_visited", value: true },
                    ],
                  },
                ],
                edges: [
                  { id: "e1", source: "n_evt", target: "n_cond" },
                  { id: "e2", source: "n_cond", target: "n_fx" },
                  { id: "e3", source: "n_fx", target: "n_fp" },
                ],
              },
            },
            {
              id: `${root}_lst_welcome`,
              on: "beat.entered",
              when: { beatId: hubId },
              stateCondition: {
                op: "eq",
                source: "flag",
                key: "chain_visited",
                value: true,
              },
              graph: {
                nodes: [
                  { id: "n_w", type: "event" },
                  {
                    id: "n_wc",
                    type: "stateCondition",
                    condition: {
                      op: "eq",
                      source: "flag",
                      key: "chain_visited",
                      value: true,
                    },
                  },
                  { id: "n_wfp", type: "followPath", edgeId: `${root}_edge_hub_welcome` },
                ],
                edges: [
                  { id: "e_w1", source: "n_w", target: "n_wc" },
                  { id: "e_w2", source: "n_wc", target: "n_wfp" },
                ],
              },
            },
          ],
        },
      },
      {
        id: chainId,
        sceneId,
        kind: "narration",
        title: "Story chain",
        body: { text: "You followed the story chain away from the bar." },
      },
      {
        id: welcomeId,
        sceneId,
        kind: "narration",
        title: "Welcome back",
        body: { text: "Welcome back to the bar floor.", showContinue: true },
      },
    ],
    edges: {
      actScene: [{ id: `${root}_as`, fromActId: actId, toSceneId: sceneId }],
      sceneBeat: [{ id: `${root}_sb`, fromSceneId: sceneId, toBeatId: hubId }],
      beat: [
        { id: `${root}_edge_hub_chain`, fromBeatId: hubId, toBeatId: chainId, kind: "default" },
        { id: `${root}_edge_chain_hub`, fromBeatId: chainId, toBeatId: hubId, kind: "default" },
        { id: `${root}_edge_hub_welcome`, fromBeatId: hubId, toBeatId: welcomeId, kind: "default" },
      ],
    },
    libraries: {
      characters: [
        { id: "alice", name: "Alice" },
        { id: "bob", name: "Bob" },
      ],
      sets: [
        {
          id: setId,
          name: "Neon Bar",
          locations: [
            { id: boothA, name: "Booth A" },
            { id: boothB, name: "Booth B" },
          ],
        },
      ],
      attributes: [],
      objects: [],
      plotElements: [],
      locations: [],
      flags: [
        { key: "bar_phase", initial: 0 },
        { key: "chain_visited", initial: false },
      ],
      assets: [],
    },
    randomEncounterAllowances: [],
    authoringMeta: {
      liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
        "2026-01-01T00:00:00.000Z",
      ),
    },
  };
}

describe("StoryPlaySession stage actions (BR-19, T-15)", () => {
  it("bar hub play entry stays on hub with stage actions at cold start (e2e fixture)", () => {
    const document = barHubPhasePlayDocument();
    const session = new StoryPlaySession(document, undefined, {
      presentationAck: "ui",
    });
    const vm = session.getViewModel();
    expect(vm.beatKind).toBe("liveSet");
    expect(vm.stageActionsEnabled).toBe(true);
    expect(vm.stageActiveSetName).toBe("Neon Bar");
    expect(vm.stageActionCharacters.map((row) => row.characterId).sort()).toEqual([
      "alice",
      "bob",
    ]);
    expect(vm.position.beatId).toBe(document.entry.beatId);
    expect(vm.narrationText ?? "").not.toMatch(/welcome back/i);
  });

  it("bar hub stage action move to Booth A follows the conditional chain beat (e2e)", () => {
    const document = barHubPhasePlayDocument();
    const session = new StoryPlaySession(document, undefined, {
      presentationAck: "ui",
    });
    session.executeStageAction("alice", {
      kind: "moveToLocation",
      locationId: "booth_a",
    });
    const vm = session.getViewModel();
    expect(vm.beatKind).toBe("narration");
    expect(vm.narrationText).toBe("You followed the story chain away from the bar.");
  });

  it("enables stage actions only on a liveSet beat", () => {
    const document = liveSetStageDocument();
    const hubId = document.entry.beatId;
    const narrationId = `${document.id}_narration`;
    const session = new StoryPlaySession(document, undefined, {
      presentationAck: "immediate",
    });

    expect(session.getViewModel().stageActionsEnabled).toBe(true);
    expect(session.getViewModel().stageActionCharacters).toHaveLength(2);

    session.selectPath(`${document.id}_edge`);

    expect(session.getViewModel().beatKind).toBe("narration");
    expect(session.getViewModel().stageActionsEnabled).toBe(false);
    expect(session.getViewModel().stageActionCharacters).toEqual([]);

    session.restart();
    expect(session.getViewModel().position.beatId).toBe(hubId);
    expect(session.getViewModel().stageActionsEnabled).toBe(true);

    session.executeStageAction("alice", { kind: "leaveSet" });
    expect(session.getViewModel().stageCast).toEqual([]);

    session.selectPath(`${document.id}_edge`);
    expect(session.getViewModel().position.beatId).toBe(narrationId);
    expect(() => session.executeStageAction("alice", { kind: "enterSet" })).toThrow(/live set/i);
  });

  it("does not emit location stage events while idle on a Live Set (T-15)", () => {
    const document = liveSetStageDocument();
    const hub = document.beats.find((beat) => beat.kind === "liveSet")!;
    hub.body = {
      listeners: [
        {
          id: "lst_loc",
          on: "characterEnteredSetLocation",
          when: {
            characterId: "alice",
            setId: "bar_floor",
            locationId: "booth_b",
          },
          graph: {
            nodes: [
              { id: "n1", type: "event" },
              {
                id: "n2",
                type: "applyEffects",
                effects: [{ op: "setFlag", key: "location_fired", value: true }],
              },
            ],
            edges: [{ id: "e1", source: "n1", target: "n2" }],
          },
        },
      ],
    };

    const session = new StoryPlaySession(document, undefined, {
      presentationAck: "immediate",
    });
    const dispatchSpy = vi.spyOn(
      session as unknown as { dispatchEvent: (event: string) => void },
      "dispatchEvent",
    );

    expect(session.getViewModel().beatKind).toBe("liveSet");
    expect(session.getLiveState().flags.get("location_fired")).toBe(false);
    const idleEvents = dispatchSpy.mock.calls.map((call) => call[0] as string);
    expect(idleEvents.filter((event) => event === "characterEnteredSetLocation")).toHaveLength(
      0,
    );
    dispatchSpy.mockRestore();
  });

  it("executeStageAction enter and move emit stage events and refresh the cast", () => {
    const document = liveSetStageDocument();
    const session = new StoryPlaySession(document, undefined, {
      presentationAck: "immediate",
    });

    expect(session.getViewModel().stageCast.map((m) => m.characterId)).toEqual(["alice"]);
    expect(
      session
        .getViewModel()
        .stageActionCharacters.find((row) => row.characterId === "bob")?.options.map(
          (option) => option.label,
        ),
    ).toEqual(["Enter set"]);

    session.executeStageAction("bob", { kind: "enterSet" });
    expect(session.getViewModel().stageCast.map((m) => m.characterId).sort()).toEqual([
      "alice",
      "bob",
    ]);

    session.executeStageAction("alice", { kind: "moveToLocation", locationId: "booth_b" });
    const alice = session.getViewModel().stageCast.find((m) => m.characterId === "alice");
    expect(alice?.locationName).toBe("Booth B");

    session.executeStageAction("alice", { kind: "leaveSet" });
    expect(session.getViewModel().stageCast.map((m) => m.characterId)).toEqual(["bob"]);
  });
});