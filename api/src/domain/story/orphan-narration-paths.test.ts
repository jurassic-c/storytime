import { storyDocumentSchema, type StoryDocument } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { createMinimalStoryDocument, testStoryBeat } from "./minimal-story-graph-factory.js";
import {
  listOrphanNarrationPaths,
  pruneOrphanNarrationPaths,
} from "./orphan-narration-paths.js";

function documentWithNarrationPaths(options: {
  referencedPathId?: string;
  orphanPathId?: string;
  choicePathId?: string;
  includeFollowEdge?: boolean;
}): StoryDocument {
  const base = createMinimalStoryDocument({
    storyId: "story-orphan",
    stampLiveSetMigration: false,
  });
  const sceneId = base.entry.sceneId;
  const narrationId = base.entry.beatId;
  const targetId = "story-orphan_beat_target";
  const hubId = "story-orphan_beat_hub";
  const choiceId = "story-orphan_choice_1";

  const referencedPathId = options.referencedPathId ?? "path_referenced";
  const orphanPathId = options.orphanPathId ?? "path_orphan";
  const choicePathId = options.choicePathId ?? "path_choice";

  const beats = [
    {
      id: narrationId,
      sceneId,
      kind: "narration",
      title: "Start",
      body: { text: "Hello" },
      reactions:
        options.includeFollowEdge === false
          ? []
          : [
              {
                on: "beat.entered",
                do: [{ op: "followEdge" as const, edgeId: referencedPathId }],
              },
            ],
    },
    {
      id: targetId,
      sceneId,
      kind: "narration",
      title: "Target",
      body: { text: "There" },
    },
    {
      id: hubId,
      sceneId,
      kind: "narration",
      title: "Hub",
      body: { text: "Hub" },
    },
    {
      id: choiceId,
      sceneId,
      kind: "choice",
      title: "Pick",
      body: {},
    },
  ];

  return storyDocumentSchema.parse({
    ...base,
    beats,
    edges: {
      ...base.edges,
      beat: [
        {
          id: referencedPathId,
          fromBeatId: narrationId,
          toBeatId: targetId,
          kind: "default",
        },
        {
          id: orphanPathId,
          fromBeatId: narrationId,
          toBeatId: hubId,
          kind: "default",
        },
        {
          id: choicePathId,
          fromBeatId: choiceId,
          toBeatId: targetId,
          kind: "choice",
          label: "A",
        },
        {
          id: "path_choice_orphan",
          fromBeatId: choiceId,
          toBeatId: hubId,
          kind: "choice",
          label: "B",
        },
      ],
    },
  });
}

describe("orphan narration paths", () => {
  it("lists unreferenced non-choice paths leaving narration beats", () => {
    const document = documentWithNarrationPaths({});

    const orphans = listOrphanNarrationPaths(document);

    expect(orphans.map((path) => path.id)).toEqual(["path_orphan"]);
  });

  it("prune removes orphan narration paths but keeps referenced and choice paths", () => {
    const document = documentWithNarrationPaths({});

    const result = pruneOrphanNarrationPaths(document);

    expect(result.changed).toBe(true);
    expect(result.removedEdgeIds).toEqual(["path_orphan"]);
    expect(result.document.edges.beat.map((path) => path.id)).toEqual([
      "path_referenced",
      "path_choice",
      "path_choice_orphan",
    ]);
    expect(result.document.version).toBe("1.0.1");
  });

  it("keeps narration paths referenced by followEdge in any reaction do list", () => {
    const base = createMinimalStoryDocument({
      storyId: "story-multi",
      stampLiveSetMigration: false,
    });
    const sceneId = base.entry.sceneId;
    const beatId = base.entry.beatId;
    const targetA = "story-multi_beat_a";
    const targetB = "story-multi_beat_b";
    const pathA = "path_a";
    const pathB = "path_b";

    const document = storyDocumentSchema.parse({
      ...base,
      beats: [
        {
          id: beatId,
          sceneId,
          kind: "narration",
          title: "Narration",
          body: { text: "x" },
          reactions: [
            {
              on: "beat.entered",
              do: [
                { op: "revealContinue" },
                { op: "followEdge", edgeId: pathB },
              ],
            },
            {
              on: "timer.completed",
              when: { attachmentId: "att_1" },
              do: [{ op: "followEdge", edgeId: pathA }],
            },
          ],
        },
        {
          id: targetA,
          sceneId,
          kind: "narration",
          title: "A",
          body: { text: "" },
        },
        {
          id: targetB,
          sceneId,
          kind: "narration",
          title: "B",
          body: { text: "" },
        },
      ],
      edges: {
        ...base.edges,
        beat: [
          { id: pathA, fromBeatId: beatId, toBeatId: targetA, kind: "default" },
          { id: pathB, fromBeatId: beatId, toBeatId: targetB },
        ],
      },
    });

    const result = pruneOrphanNarrationPaths(document);

    expect(result.changed).toBe(false);
    expect(result.document.edges.beat).toHaveLength(2);
  });

  it("treats narration scene-graph edges as valid on converted docs without followEdge", () => {
    const base = createMinimalStoryDocument({ storyId: "story_br24_edge" });
    const sceneId = base.entry.sceneId;
    const narrationId = base.entry.beatId;
    const hubId = "story_br24_edge_beat_hub";
    const document = storyDocumentSchema.parse({
      ...base,
      beats: [
        ...base.beats,
        testStoryBeat({
          id: hubId,
          sceneId,
          kind: "narration",
          title: "Hub",
          body: { text: "Hub" },
        }),
      ],
      edges: {
        ...base.edges,
        beat: [
          {
            id: "path_br24_scene",
            fromBeatId: narrationId,
            toBeatId: hubId,
            kind: "default" as const,
          },
        ],
      },
    });
    expect(listOrphanNarrationPaths(document)).toEqual([]);
    const pruned = pruneOrphanNarrationPaths(document);
    expect(pruned.changed).toBe(false);
    expect(pruned.document.edges.beat).toHaveLength(document.edges.beat.length);
  });

  it("is idempotent", () => {
    const document = documentWithNarrationPaths({});
    const first = pruneOrphanNarrationPaths(document);
    const second = pruneOrphanNarrationPaths(first.document);

    expect(second.changed).toBe(false);
    expect(second.document).toEqual(first.document);
  });

  it("does not treat choice-sourced paths as orphans when unreferenced", () => {
    const document = documentWithNarrationPaths({ includeFollowEdge: false });
    const pruned = pruneOrphanNarrationPaths(document);

    expect(pruned.removedEdgeIds).toContain("path_orphan");
    expect(pruned.document.edges.beat.some((path) => path.id === "path_choice")).toBe(
      true,
    );
    expect(
      pruned.document.edges.beat.some((path) => path.id === "path_choice_orphan"),
    ).toBe(true);
  });
});