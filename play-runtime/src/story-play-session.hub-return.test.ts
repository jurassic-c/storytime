import {
  createCompleteLiveSetBeatsMigrationStamp,
  type StoryDocument,
} from "@storytime/schema";
import { describe, expect, it, vi } from "vitest";

import { StoryPlaySession } from "./story-play-session.js";

const departedCondition = {
  op: "not",
  gate: { op: "eq", source: "flag", key: "departed_hub", value: true },
} as const;

function hubReturnPlayDocument(): StoryDocument {
  const storyId = "story_hub_return";
  const actId = `${storyId}_act`;
  const sceneId = `${storyId}_scene`;
  const hubId = `${storyId}_hub`;
  const moveId = `${storyId}_move`;
  const chainId = `${storyId}_chain`;
  const welcomeId = `${storyId}_welcome`;
  const setId = "bar_floor";
  const boothId = "booth_a";

  return {
    formatVersion: 1,
    id: storyId,
    title: "Hub return",
    version: "1.0.0",
    entry: { actId, sceneId, beatId: hubId },
    acts: [{ id: actId, title: "Act", order: 1 }],
    scenes: [
      {
        id: sceneId,
        title: "Bar",
        entryBeatId: hubId,
        attachedSetIds: [setId],
        activeSetId: setId,
        attachedCharacterIds: ["alice"],
        characterSetPlayStart: {
          alice: { [setId]: { present: true } },
        },
        sceneRules: [
          {
            id: `${storyId}_rule_mark_depart`,
            on: "beat.entered",
            when: { beatId: hubId },
            stateCondition: departedCondition,
            graph: {
              nodes: [
                { id: "n_evt_mark", type: "event" },
                {
                  id: "n_apply_mark",
                  type: "applyEffects",
                  effects: [{ op: "setFlag", key: "departed_hub", value: true }],
                },
              ],
              edges: [{ id: "e_mark", source: "n_evt_mark", target: "n_apply_mark" }],
            },
          },
          {
            id: `${storyId}_rule_return`,
            on: "beat.entered",
            when: { beatId: hubId },
            graph: {
              nodes: [
                { id: "n_evt2", type: "event" },
                {
                  id: "n_apply",
                  type: "applyEffects",
                  effects: [{ op: "setFlag", key: "returned_to_hub", value: true }],
                },
              ],
              edges: [{ id: "e3", source: "n_evt2", target: "n_apply" }],
            },
          },
          {
            id: `${storyId}_rule_location`,
            on: "characterEnteredSetLocation",
            when: { characterId: "alice", setId, locationId: boothId },
            graph: {
              nodes: [
                { id: "n_loc", type: "event" },
                {
                  id: "n_loc_apply",
                  type: "applyEffects",
                  effects: [{ op: "setFlag", key: "saw_location_enter", value: true }],
                },
              ],
              edges: [{ id: "e4", source: "n_loc", target: "n_loc_apply" }],
            },
          },
        ],
      },
    ],
    beats: [
      {
        id: hubId,
        sceneId,
        kind: "liveSet",
        title: "Bar floor",
        body: {
          listeners: [
            {
              id: `${storyId}_lst_depart`,
              on: "beat.entered",
              when: { beatId: hubId },
              stateCondition: departedCondition,
              graph: {
                nodes: [
                  { id: "n_evt", type: "event" },
                  {
                    id: "n_cond",
                    type: "stateCondition",
                    condition: departedCondition,
                  },
                  { id: "n_fp", type: "followPath", edgeId: `${storyId}_edge_hub_move` },
                ],
                edges: [
                  { id: "e1", source: "n_evt", target: "n_cond" },
                  { id: "e2", source: "n_cond", target: "n_fp" },
                ],
              },
            },
            {
              id: `${storyId}_lst_welcome`,
              on: "beat.entered",
              when: { beatId: hubId },
              stateCondition: {
                op: "eq",
                source: "flag",
                key: "departed_hub",
                value: true,
              },
              graph: {
                nodes: [
                  { id: "n_w", type: "event" },
                  {
                    id: "n_w_cond",
                    type: "stateCondition",
                    condition: {
                      op: "eq",
                      source: "flag",
                      key: "departed_hub",
                      value: true,
                    },
                  },
                  { id: "n_w_fp", type: "followPath", edgeId: `${storyId}_edge_hub_welcome` },
                ],
                edges: [
                  { id: "e_w1", source: "n_w", target: "n_w_cond" },
                  { id: "e_w2", source: "n_w_cond", target: "n_w_fp" },
                ],
              },
            },
          ],
        },
      },
      {
        id: moveId,
        sceneId,
        kind: "moveCharacter",
        title: "Alice to booth",
        body: {
          steps: [
            {
              op: "moveCharacterToLocation",
              characterId: "alice",
              setId,
              locationId: boothId,
            },
          ],
        },
      },
      {
        id: chainId,
        sceneId,
        kind: "narration",
        title: "Chain",
        body: { text: "Away from hub." },
      },
      {
        id: welcomeId,
        sceneId,
        kind: "narration",
        title: "Welcome back",
        body: { text: "Welcome back.", showContinue: true },
      },
    ],
    edges: {
      actScene: [{ id: `${storyId}_as`, fromActId: actId, toSceneId: sceneId }],
      sceneBeat: [{ id: `${storyId}_sb`, fromSceneId: sceneId, toBeatId: hubId }],
      beat: [
        { id: `${storyId}_edge_hub_move`, fromBeatId: hubId, toBeatId: moveId },
        { id: `${storyId}_edge_move_chain`, fromBeatId: moveId, toBeatId: chainId },
        { id: `${storyId}_edge_chain_hub`, fromBeatId: chainId, toBeatId: hubId },
        { id: `${storyId}_edge_hub_welcome`, fromBeatId: hubId, toBeatId: welcomeId },
      ],
    },
    libraries: {
      characters: [{ id: "alice", name: "Alice" }],
      sets: [
        {
          id: setId,
          name: "Bar floor",
          locations: [{ id: boothId, name: "Booth A" }],
        },
      ],
      attributes: [],
      objects: [],
      plotElements: [],
      locations: [],
      flags: [{ key: "departed_hub", initial: false }],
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

function waitingHubDocument(): StoryDocument {
  const storyId = "story_hub_wait";
  const actId = `${storyId}_act`;
  const sceneId = `${storyId}_scene`;
  const hubId = `${storyId}_hub`;
  const chainId = `${storyId}_chain`;
  const document = hubReturnPlayDocument();
  document.id = storyId;
  document.entry = { actId, sceneId, beatId: hubId };
  document.acts[0]!.id = actId;
  const scene = document.scenes[0]!;
  scene.id = sceneId;
  scene.entryBeatId = hubId;
  const hubBeat = document.beats.find((beat) => beat.kind === "liveSet")!;
  hubBeat.id = hubId;
  hubBeat.sceneId = sceneId;
  document.beats = [
    hubBeat,
    {
      id: chainId,
      sceneId,
      kind: "narration",
      title: "Chain",
      body: { text: "Away." },
    },
  ];
  const hub = hubBeat;
  hub.beatListeners = [
    {
      id: "lst_marker",
      on: "beat.entered",
      when: { beatId: hubId },
      graph: {
        nodes: [
          { id: "n1", type: "event" },
          {
            id: "n2",
            type: "applyEffects",
            effects: [{ op: "setFlag", key: "hub_entered", value: true }],
          },
        ],
        edges: [{ id: "e1", source: "n1", target: "n2" }],
      },
    },
  ];
  hub.body.listeners = [];
  document.edges.beat = [
    { id: `${storyId}_edge_hub_chain`, fromBeatId: hubId, toBeatId: chainId },
    { id: `${storyId}_edge_chain_hub`, fromBeatId: chainId, toBeatId: hubId },
  ];
  return document;
}

type SessionInternals = StoryPlaySession & {
  enterBeat: (beatId: string) => void;
  liveSetFollowPathSlot: { setFollowPath: (edgeId: string) => void };
};

describe("StoryPlaySession hub return (BR-17)", () => {
  it("fires beat.entered on hub return without characterEnteredSetLocation when slot unchanged", () => {
    const session = new StoryPlaySession(hubReturnPlayDocument(), undefined, {
      presentationAck: "immediate",
    });

    expect(session.getLiveState().flags.get("saw_location_enter")).toBe(true);
    expect(session.getLiveState().flags.get("returned_to_hub")).toBe(true);
    expect(session.getViewModel().narrationText).toBe("Welcome back.");

    const dispatchSpy = vi.spyOn(
      session as unknown as { dispatchEvent: (event: string) => void },
      "dispatchEvent",
    );
    session.acknowledgeBeatPresented();
    const events = dispatchSpy.mock.calls.map((call) => call[0] as string);
    expect(events.filter((event) => event === "characterEnteredSetLocation")).toHaveLength(0);
    dispatchSpy.mockRestore();
  });

  it("discards a stale follow path when re-entering the Live Set hub", () => {
    const document = waitingHubDocument();
    const hubId = document.entry.beatId;
    const chainId = `${document.id}_chain`;
    const session = new StoryPlaySession(document, undefined, {
      presentationAck: "immediate",
    }) as SessionInternals;

    expect(session.getViewModel().beatKind).toBe("liveSet");
    session.liveSetFollowPathSlot.setFollowPath(`${document.id}_edge_hub_chain`);
    session.enterBeat(chainId);
    session.enterBeat(hubId);

    expect(session.getViewModel().beatKind).toBe("liveSet");
    expect(session.getViewModel().position.beatId).toBe(hubId);
    expect(session.getLiveState().flags.get("hub_entered")).toBe(true);
  });
});