import { createCompleteLiveSetBeatsMigrationStamp } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { createMinimalStoryDocument, testStoryBeat } from "./minimal-story-graph-factory.js";
import { validateLiveSetListeners } from "./live-set-validation.js";

function hubWithListeners(listeners: Array<Record<string, unknown>>) {
  const document = createMinimalStoryDocument({ storyId: "story_overlap" });
  document.beats.push(
    testStoryBeat({
      id: "hub",
      sceneId: document.entry.sceneId,
      kind: "liveSet",
      title: "Hub",
      body: { listeners },
    }),
  );
  document.edges.beat.push(
    { id: "edge_a", fromBeatId: "hub", toBeatId: document.entry.beatId },
    { id: "edge_b", fromBeatId: "hub", toBeatId: document.entry.beatId },
  );
  document.authoringMeta = {
    liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
      "2026-01-01T00:00:00.000Z",
    ),
  };
  return document;
}

describe("validateLiveSetListeners overlapping follow paths", () => {
  it("warns OVERLAPPING_UNCONDITIONED_FOLLOW when two unconditioned listeners share event and when", () => {
    const document = hubWithListeners([
      {
        id: "lst_1",
        on: "beat.entered",
        when: { beatId: "hub" },
        graph: {
          nodes: [
            { id: "n1_evt", type: "event" },
            { id: "n1_fp", type: "followPath", edgeId: "edge_a" },
          ],
          edges: [{ id: "e1", source: "n1_evt", target: "n1_fp" }],
        },
      },
      {
        id: "lst_2",
        on: "beat.entered",
        when: { beatId: "hub" },
        graph: {
          nodes: [
            { id: "n2_evt", type: "event" },
            { id: "n2_fp", type: "followPath", edgeId: "edge_b" },
          ],
          edges: [{ id: "e2", source: "n2_evt", target: "n2_fp" }],
        },
      },
    ]);
    const issues = validateLiveSetListeners(document);
    expect(issues).toContainEqual(
      expect.objectContaining({
        code: "OVERLAPPING_UNCONDITIONED_FOLLOW",
        beatId: "hub",
      }),
    );
  });

  it("does not warn when only one listener has a follow path", () => {
    const document = hubWithListeners([
      {
        id: "lst_1",
        on: "beat.entered",
        when: { beatId: "hub" },
        graph: {
          nodes: [{ id: "n1_evt", type: "event" }],
          edges: [],
        },
      },
      {
        id: "lst_2",
        on: "beat.entered",
        when: { beatId: "hub" },
        graph: {
          nodes: [
            { id: "n2_evt", type: "event" },
            { id: "n2_fp", type: "followPath", edgeId: "edge_b" },
          ],
          edges: [{ id: "e2", source: "n2_evt", target: "n2_fp" }],
        },
      },
    ]);
    expect(
      validateLiveSetListeners(document).some(
        (issue) => issue.code === "OVERLAPPING_UNCONDITIONED_FOLLOW",
      ),
    ).toBe(false);
  });
});