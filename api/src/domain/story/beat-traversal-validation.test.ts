import { createCompleteLiveSetBeatsMigrationStamp } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import {
  validateAmbiguousBeatTraversal,
  validateEdgeElseAndGates,
  validateGatedPathOverlap,
} from "./beat-traversal-validation.js";
import {
  createMinimalStoryDocument,
  satisfySetPlayReadyForAllScenes,
  testStoryBeat,
} from "./minimal-story-graph-factory.js";
import { isStoryPlayReady } from "./story-play-ready.js";
import { storyValidationService } from "./story-validation-service.js";

function withStamp(document: ReturnType<typeof createMinimalStoryDocument>) {
  return satisfySetPlayReadyForAllScenes({
    ...document,
    authoringMeta: {
      liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
        "2026-01-01T00:00:00.000Z",
      ),
    },
  });
}

function stampedEntryWithTwoEdges() {
  const base = createMinimalStoryDocument({ storyId: "story_ambiguous" });
  const sceneId = base.entry.sceneId;
  const entryId = base.entry.beatId;
  const choiceA = "story_ambiguous_choice_a";
  const choiceB = "story_ambiguous_choice_b";
  return withStamp({
    ...base,
    beats: [
      ...base.beats,
      testStoryBeat({
        id: choiceA,
        sceneId,
        kind: "choice",
        title: "Fork A",
        body: { text: "" },
      }),
      testStoryBeat({
        id: choiceB,
        sceneId,
        kind: "choice",
        title: "Fork B",
        body: { text: "" },
      }),
    ],
    edges: {
      ...base.edges,
      beat: [
        { id: "edge_a", fromBeatId: entryId, toBeatId: choiceA },
        { id: "edge_b", fromBeatId: entryId, toBeatId: choiceB },
      ],
    },
  });
}

describe("validateAmbiguousBeatTraversal", () => {
  it("warns AMBIGUOUS_BEAT_TRAVERSAL for converted docs with two ungated narration outgoing edges", () => {
    const document = stampedEntryWithTwoEdges();
    const { warnings, errors } = validateAmbiguousBeatTraversal(document);
    expect(errors).toEqual([]);
    expect(warnings).toEqual([
      expect.objectContaining({
        code: "AMBIGUOUS_BEAT_TRAVERSAL",
        beatId: document.entry.beatId,
      }),
    ]);
  });

  it("emits nothing when only one outgoing edge exists", () => {
    const document = stampedEntryWithTwoEdges();
    document.edges.beat = document.edges.beat.slice(0, 1);
    expect(validateAmbiguousBeatTraversal(document)).toEqual({ errors: [], warnings: [] });
  });

  it("allows play-ready for two ungated edges (warning only per TQ-06)", () => {
    const document = stampedEntryWithTwoEdges();
    const validation = storyValidationService.validate(document);
    expect(validation.errors).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "AMBIGUOUS_BEAT_TRAVERSAL" }),
      ]),
    );
    expect(validation.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "AMBIGUOUS_BEAT_TRAVERSAL" }),
      ]),
    );
    expect(isStoryPlayReady(validation)).toBe(true);
  });

  it("has no issues for exclusive eq gated fork without Else", () => {
    const document = stampedEntryWithTwoEdges();
    const sceneId = document.entry.sceneId;
    document.entityAttributeDefinitions = {
      ...document.entityAttributeDefinitions,
      scene: [{ machineName: "branch", label: "Branch", valueType: "string" }],
    };
    document.edges.beat = [
      {
        id: "edge_a",
        fromBeatId: document.entry.beatId,
        toBeatId: "story_ambiguous_choice_a",
        gates: [
          {
            op: "eq",
            source: "attribute",
            key: `scenes.${sceneId}.branch`,
            value: "a",
          },
        ],
      },
      {
        id: "edge_b",
        fromBeatId: document.entry.beatId,
        toBeatId: "story_ambiguous_choice_b",
        gates: [
          {
            op: "eq",
            source: "attribute",
            key: `scenes.${sceneId}.branch`,
            value: "b",
          },
        ],
      },
    ];
    expect(validateAmbiguousBeatTraversal(document)).toEqual({ errors: [], warnings: [] });
    expect(isStoryPlayReady(storyValidationService.validate(document))).toBe(true);
  });

  it("has no issues for gated fork with Else", () => {
    const document = stampedEntryWithTwoEdges();
    const sceneId = document.entry.sceneId;
    document.edges.beat = [
      {
        id: "edge_a",
        fromBeatId: document.entry.beatId,
        toBeatId: "story_ambiguous_choice_a",
        gates: [
          {
            op: "eq",
            source: "attribute",
            key: `scenes.${sceneId}.branch`,
            value: "good",
          },
        ],
      },
      {
        id: "edge_else",
        fromBeatId: document.entry.beatId,
        toBeatId: "story_ambiguous_choice_b",
        isElse: true,
      },
    ];
    expect(validateAmbiguousBeatTraversal(document)).toEqual({ errors: [], warnings: [] });
  });

  it("warns on identical gate sets", () => {
    const document = stampedEntryWithTwoEdges();
    const gate = {
      op: "eq" as const,
      source: "flag" as const,
      key: "x",
      value: 1,
    };
    document.edges.beat = [
      { id: "edge_a", fromBeatId: document.entry.beatId, toBeatId: "story_ambiguous_choice_a", gates: [gate] },
      { id: "edge_b", fromBeatId: document.entry.beatId, toBeatId: "story_ambiguous_choice_b", gates: [gate] },
    ];
    const { warnings } = validateAmbiguousBeatTraversal(document);
    expect(warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "AMBIGUOUS_GATE_OVERLAP" }),
      ]),
    );
  });

  it("errors on multiple Else edges from same beat", () => {
    const document = stampedEntryWithTwoEdges();
    document.edges.beat = [
      { id: "edge_a", fromBeatId: document.entry.beatId, toBeatId: "story_ambiguous_choice_a", isElse: true },
      { id: "edge_b", fromBeatId: document.entry.beatId, toBeatId: "story_ambiguous_choice_b", isElse: true },
    ];
    const { errors } = validateAmbiguousBeatTraversal(document);
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "MULTIPLE_ELSE_EDGES" }),
      ]),
    );
  });

  it("errors on gated Else edge", () => {
    const document = stampedEntryWithTwoEdges();
    document.edges.beat = [
      {
        id: "edge_a",
        fromBeatId: document.entry.beatId,
        toBeatId: "story_ambiguous_choice_a",
        isElse: true,
        gates: [{ op: "eq", source: "flag", key: "x", value: true }],
      },
    ];
    const { errors } = validateAmbiguousBeatTraversal(document);
    expect(errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: "GATED_ELSE_EDGE" })]),
    );
  });
});

describe("validateEdgeElseAndGates", () => {
  it("errors on Else on choice path", () => {
    const base = createMinimalStoryDocument({ storyId: "choice_else" });
    const choiceId = "choice_else_fork";
    const document = withStamp({
      ...base,
      beats: [
        ...base.beats,
        testStoryBeat({
          id: choiceId,
          sceneId: base.entry.sceneId,
          kind: "choice",
          title: "Pick",
          body: { text: "" },
        }),
      ],
      edges: {
        ...base.edges,
        beat: [
          {
            id: "opt",
            fromBeatId: choiceId,
            toBeatId: base.entry.beatId,
            kind: "choice",
            isElse: true,
          },
        ],
      },
    });
    const { errors } = validateEdgeElseAndGates(document);
    expect(errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: "ELSE_ON_CHOICE_PATH" })]),
    );
  });
});

describe("validateGatedPathOverlap", () => {
  it("does not warn for eq vs not(eq) on the same key and value", () => {
    const eqGate = {
      op: "eq" as const,
      source: "attribute" as const,
      key: "scenes.s1.branch",
      value: "a",
    };
    const issues = validateGatedPathOverlap(
      [
        { id: "a", fromBeatId: "b", toBeatId: "c", gates: [eqGate] },
        {
          id: "d",
          fromBeatId: "b",
          toBeatId: "e",
          gates: [{ op: "not", gate: eqGate }],
        },
      ],
      "b",
    );
    expect(issues).toEqual([]);
  });

  it("warns once when two edges share the same positive eq gate", () => {
    const gate = {
      op: "eq" as const,
      source: "flag" as const,
      key: "x",
      value: 1,
    };
    const issues = validateGatedPathOverlap(
      [
        { id: "a", fromBeatId: "b", toBeatId: "c", gates: [gate] },
        { id: "d", fromBeatId: "b", toBeatId: "e", gates: [gate] },
      ],
      "b",
    );
    expect(issues.filter((item) => item.code === "AMBIGUOUS_GATE_OVERLAP")).toHaveLength(1);
  });

  it("warns when two ungated edges are present", () => {
    const issues = validateGatedPathOverlap(
      [
        { id: "a", fromBeatId: "b", toBeatId: "c" },
        { id: "d", fromBeatId: "b", toBeatId: "e" },
      ],
      "b",
    );
    expect(issues).toEqual([
      expect.objectContaining({ code: "AMBIGUOUS_BEAT_TRAVERSAL" }),
    ]);
  });
});

describe("validateEdgeElseAndGates extended", () => {
  it("errors ELSE_ON_LIVE_SET_PATH", () => {
    const base = createMinimalStoryDocument({ storyId: "live_set_else" });
    const liveSetId = "live_set_else_hub";
    const document = withStamp({
      ...base,
      beats: [
        ...base.beats,
        testStoryBeat({
          id: liveSetId,
          sceneId: base.entry.sceneId,
          kind: "liveSet",
          title: "Hub",
          body: { listeners: [] },
        }),
      ],
      edges: {
        ...base.edges,
        beat: [
          {
            id: "else_edge",
            fromBeatId: liveSetId,
            toBeatId: base.entry.beatId,
            isElse: true,
          },
        ],
      },
    });
    const { errors } = validateEdgeElseAndGates(document);
    expect(errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: "ELSE_ON_LIVE_SET_PATH" })]),
    );
  });

  it("errors FOLLOW_PATH_TARGETS_ELSE_EDGE", () => {
    const base = createMinimalStoryDocument({ storyId: "follow_else" });
    const liveSetId = "follow_else_hub";
    const elseEdgeId = "follow_else_edge";
    const document = withStamp({
      ...base,
      beats: [
        ...base.beats,
        testStoryBeat({
          id: liveSetId,
          sceneId: base.entry.sceneId,
          kind: "liveSet",
          title: "Hub",
          body: {
            listeners: [
              {
                id: "l1",
                on: "beat.entered",
                when: { beatId: liveSetId },
                graph: {
                  nodes: [
                    { id: "n_evt", type: "event" },
                    { id: "n1", type: "followPath", edgeId: elseEdgeId },
                  ],
                  edges: [{ id: "e1", source: "n_evt", target: "n1" }],
                },
              },
            ],
          },
        }),
      ],
      edges: {
        ...base.edges,
        beat: [
          {
            id: elseEdgeId,
            fromBeatId: liveSetId,
            toBeatId: base.entry.beatId,
            isElse: true,
          },
        ],
      },
    });
    const { errors } = validateEdgeElseAndGates(document);
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "ELSE_ON_LIVE_SET_PATH" }),
        expect.objectContaining({ code: "FOLLOW_PATH_TARGETS_ELSE_EDGE" }),
      ]),
    );
  });

  it("warns AMBIGUOUS_BEAT_TRAVERSAL for converted dialog lines-only beats with two plain exits", () => {
    const base = createMinimalStoryDocument({ storyId: "dialog_br24" });
    const sceneId = base.entry.sceneId;
    const dialogId = "dialog_br24_dialog";
    const forkA = "dialog_br24_a";
    const forkB = "dialog_br24_b";
    const document = withStamp({
      ...base,
      beats: [
        ...base.beats,
        testStoryBeat({
          id: dialogId,
          sceneId,
          kind: "dialog",
          title: "Talk",
          body: {
            nodes: [{ kind: "line", id: "ln1", text: "Hello" }],
          },
        }),
        testStoryBeat({
          id: forkA,
          sceneId,
          kind: "narration",
          title: "A",
          body: { text: "A" },
        }),
        testStoryBeat({
          id: forkB,
          sceneId,
          kind: "narration",
          title: "B",
          body: { text: "B" },
        }),
      ],
      edges: {
        ...base.edges,
        beat: [
          { id: "edge_a", fromBeatId: dialogId, toBeatId: forkA },
          { id: "edge_b", fromBeatId: dialogId, toBeatId: forkB },
        ],
      },
    });
    const { warnings, errors } = validateAmbiguousBeatTraversal(document);
    expect(errors).toEqual([]);
    expect(warnings).toEqual([
      expect.objectContaining({
        code: "AMBIGUOUS_BEAT_TRAVERSAL",
        beatId: dialogId,
      }),
    ]);
  });

  it("warns ELSE_ONLY_OUTGOING for finish beats", () => {
    const document = stampedEntryWithTwoEdges();
    document.edges.beat = [
      {
        id: "only_else",
        fromBeatId: document.entry.beatId,
        toBeatId: "story_ambiguous_choice_a",
        isElse: true,
      },
    ];
    const { warnings } = validateAmbiguousBeatTraversal(document);
    expect(warnings).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: "ELSE_ONLY_OUTGOING" })]),
    );
  });
});