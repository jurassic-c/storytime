import { readLiveSetBody, readListenerFollowPathEdgeId } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import {
  moveLiveSetListener,
  removeLiveSetListener,
  reorderLiveSetListeners,
} from "./story-graph-mutations.js";
import { createTestMinimalStoryDocument } from "./story-document-types.js";

function liveSetWithTwoListeners() {
  const sceneId = "story-1_scene_1";
  let document = createTestMinimalStoryDocument();
  const hubId = "live_hub";
  document = {
    ...document,
    beats: [
      ...document.beats,
      {
        id: hubId,
        sceneId,
        kind: "liveSet",
        title: "Hub",
        body: {
          listeners: [
            {
              id: "lst_a",
              on: "beat.entered",
              when: { beatId: hubId },
              graph: {
                nodes: [
                  { id: "a_evt", type: "event" },
                  { id: "a_fp", type: "followPath", edgeId: "edge_a" },
                ],
                edges: [{ id: "a_e", source: "a_evt", target: "a_fp" }],
              },
            },
            {
              id: "lst_b",
              on: "beat.entered",
              when: { beatId: hubId },
              graph: {
                nodes: [
                  { id: "b_evt", type: "event" },
                  { id: "b_fp", type: "followPath", edgeId: "edge_b" },
                ],
                edges: [{ id: "b_e", source: "b_evt", target: "b_fp" }],
              },
            },
          ],
        },
        identity: { idOverride: false },
      },
    ],
    edges: {
      ...document.edges,
      beat: [
        ...(document.edges?.beat ?? []),
        { id: "edge_a", fromBeatId: hubId, toBeatId: document.entry.beatId },
        { id: "edge_b", fromBeatId: hubId, toBeatId: document.entry.beatId },
      ],
    },
  };
  return { document, hubId };
}

describe("live set listener sequence mutations", () => {
  it("reorders listeners without changing follow path edge ids on nodes", () => {
    const { document, hubId } = liveSetWithTwoListeners();
    const reordered = reorderLiveSetListeners(document, hubId, 0, 1);
    const listeners = readLiveSetBody(reordered.beats.find((beat) => beat.id === hubId)!).listeners;
    expect(listeners.map((listener) => listener.id)).toEqual(["lst_b", "lst_a"]);
    expect(readListenerFollowPathEdgeId(listeners[0]!)).toBe("edge_b");
    expect(readListenerFollowPathEdgeId(listeners[1]!)).toBe("edge_a");
  });

  it("moves listeners up and down by index", () => {
    const { document, hubId } = liveSetWithTwoListeners();
    const down = moveLiveSetListener(document, hubId, 0, "down");
    expect(
      readLiveSetBody(down.beats.find((beat) => beat.id === hubId)!).listeners.map(
        (listener) => listener.id,
      ),
    ).toEqual(["lst_b", "lst_a"]);
    const up = moveLiveSetListener(down, hubId, 1, "up");
    expect(
      readLiveSetBody(up.beats.find((beat) => beat.id === hubId)!).listeners.map(
        (listener) => listener.id,
      ),
    ).toEqual(["lst_a", "lst_b"]);
  });

  it("removes a listener by id", () => {
    const { document, hubId } = liveSetWithTwoListeners();
    const next = removeLiveSetListener(document, hubId, "lst_a");
    expect(readLiveSetBody(next.beats.find((beat) => beat.id === hubId)!).listeners).toHaveLength(
      1,
    );
    expect(readLiveSetBody(next.beats.find((beat) => beat.id === hubId)!).listeners[0]?.id).toBe(
      "lst_b",
    );
  });
});