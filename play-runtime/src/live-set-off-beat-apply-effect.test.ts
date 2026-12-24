import {
  createCompleteLiveSetBeatsMigrationStamp,
  emptyStoryLibraries,
  type StoryDocument,
} from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { BeatActiveWindow, LiveSetFollowPathSlot } from "./live-set-dispatch-queue.js";
import { dispatchLiveSetSceneEvent } from "./live-set-listener-dispatcher.js";
import { bootstrapLiveState } from "./live-state-bootstrap.js";

function offBeatApplyDoc(): StoryDocument {
  const actId = "act";
  const sceneId = "scene";
  const entryId = "entry";
  const hubId = "hub";
  return {
    formatVersion: 1,
    id: "story_off_beat_fx",
    title: "Off beat fx",
    version: "1.0.0",
    entry: { actId, sceneId, beatId: entryId },
    acts: [{ id: actId, name: "Act", order: 1 }],
    scenes: [
      {
        id: sceneId,
        name: "Scene",
        entryBeatId: entryId,
        sceneRules: [
          {
            id: "rule_fx",
            on: "beat.entered",
            when: { beatId: entryId },
            graph: {
              nodes: [
                { id: "n_evt", type: "event" },
                {
                  id: "n_fx",
                  type: "applyEffects",
                  effects: [{ op: "setFlag", key: "off_beat_applied", value: true }],
                },
              ],
              edges: [{ id: "e1", source: "n_evt", target: "n_fx" }],
            },
          },
        ],
      },
    ],
    beats: [
      {
        id: entryId,
        sceneId,
        kind: "narration",
        title: "Entry",
        body: { text: "Start.", showContinue: true },
      },
      {
        id: hubId,
        sceneId,
        kind: "liveSet",
        title: "Hub",
        body: { listeners: [] },
      },
    ],
    edges: { actScene: [], sceneBeat: [], beat: [] },
    libraries: emptyStoryLibraries(),
    authoringMeta: {
      liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
        "2026-01-01T00:00:00.000Z",
      ),
    },
  };
}

describe("dispatchLiveSetSceneEvent off-beat apply via scene rules", () => {
  it("applies scene-rule effects when play is off the Live Set beat", () => {
    const document = offBeatApplyDoc();
    const slot = new LiveSetFollowPathSlot();
    const liveState = bootstrapLiveState(document);

    expect(liveState.flags.get("off_beat_applied")).toBeUndefined();

    dispatchLiveSetSceneEvent(
      {
        document,
        armedLiveSetBeatIds: new Set(["hub"]),
        currentBeatId: "entry",
        followPathSlot: slot,
        beatActiveWindow: new BeatActiveWindow(),
        liveState,
      },
      "beat.entered",
      { beatId: "entry" },
    );

    expect(liveState.flags.get("off_beat_applied")).toBe(true);
    expect(slot.peek()).toBeNull();
  });

  it("does not apply effects from Live Set follow-path listeners", () => {
    const actId = "act";
    const sceneId = "scene";
    const entryId = "entry";
    const hubId = "hub";
    const document: StoryDocument = {
      formatVersion: 1,
      id: "story_ls_no_apply",
      title: "No LS apply",
      version: "1.0.0",
      entry: { actId, sceneId, beatId: entryId },
      acts: [{ id: actId, name: "Act", order: 1 }],
      scenes: [{ id: sceneId, name: "Scene", entryBeatId: entryId }],
      beats: [
        {
          id: entryId,
          sceneId,
          kind: "narration",
          title: "Entry",
          body: { text: "Start." },
        },
        {
          id: hubId,
          sceneId,
          kind: "liveSet",
          title: "Hub",
          body: {
            listeners: [
              {
                id: "lst_legacy",
                on: "beat.entered",
                when: { beatId: entryId },
                graph: {
                  nodes: [
                    { id: "n1_evt", type: "event" },
                    {
                      id: "n1_fx",
                      type: "applyEffects",
                      effects: [{ op: "setFlag", key: "marker", value: true }],
                    },
                  ],
                  edges: [{ id: "e1", source: "n1_evt", target: "n1_fx" }],
                },
              },
            ],
          },
        },
      ],
      edges: { actScene: [], sceneBeat: [], beat: [] },
      libraries: emptyStoryLibraries(),
      authoringMeta: {
        liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
          "2026-01-01T00:00:00.000Z",
        ),
      },
    };

    const liveState = bootstrapLiveState(document);

    dispatchLiveSetSceneEvent(
      {
        document,
        armedLiveSetBeatIds: new Set([hubId]),
        currentBeatId: entryId,
        followPathSlot: new LiveSetFollowPathSlot(),
        beatActiveWindow: new BeatActiveWindow(),
        liveState,
      },
      "beat.entered",
      { beatId: entryId },
    );

    expect(liveState.flags.get("marker")).toBeUndefined();
  });
});