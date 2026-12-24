import {
  DEFAULT_SET_PATH_ENUM_CAP,
  defaultSetIdForAuthoring,
  enumerateEntryPaths,
  parseStoryDocument,
  resolveDefaultSetForAuthoring,
  type StoryDocument,
} from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { createMinimalStoryDocument, testStoryBeat } from "./minimal-story-graph-factory.js";
import { isStoryPlayReady } from "./story-play-ready.js";
import { storyValidationService } from "./story-validation-service.js";

function sceneWithCutChain(): StoryDocument {
  const base = createMinimalStoryDocument({ storyId: "story_default_set" });
  const sceneId = base.entry.sceneId;
  const entryBeatId = base.entry.beatId;
  const cutBeatId = "beat_cut_to_booth";
  const afterCutBeatId = "beat_after_cut";

  return parseStoryDocument({
    ...base,
    scenes: [
      {
        ...base.scenes[0],
        attachedSetIds: ["diner_lobby", "booth_closeup"],
        activeSetId: "diner_lobby",
      },
    ],
    beats: [
      ...base.beats,
      {
        id: cutBeatId,
        sceneId,
        kind: "changeActiveSet",
        title: "Cut",
        body: { setId: "booth_closeup" },
      },
      {
        id: afterCutBeatId,
        sceneId,
        kind: "narration",
        title: "After cut",
        body: { text: "Talk." },
      },
    ],
    edges: {
      ...base.edges,
      beat: [
        ...base.edges.beat,
        { id: "edge_entry_cut", fromBeatId: entryBeatId, toBeatId: cutBeatId },
        { id: "edge_cut_after", fromBeatId: cutBeatId, toBeatId: afterCutBeatId },
      ],
    },
    libraries: {
      ...base.libraries,
      sets: [
        { id: "diner_lobby", name: "Lobby" },
        { id: "booth_closeup", name: "Booth" },
      ],
    },
  });
}

function sceneWithMergeDisagreement(): StoryDocument {
  const base = createMinimalStoryDocument({ storyId: "story_merge_default" });
  const sceneId = base.entry.sceneId;
  const entryBeatId = base.entry.beatId;
  const cutBoothId = "beat_cut_booth";
  const cutLobbyId = "beat_cut_lobby";
  const mergeBeatId = "beat_merge";

  return parseStoryDocument({
    ...base,
    scenes: [
      {
        ...base.scenes[0],
        attachedSetIds: ["diner_lobby", "booth_closeup"],
        activeSetId: "diner_lobby",
      },
    ],
    beats: [
      ...base.beats,
      {
        id: cutBoothId,
        sceneId,
        kind: "changeActiveSet",
        title: "Cut booth",
        body: { setId: "booth_closeup" },
      },
      {
        id: cutLobbyId,
        sceneId,
        kind: "changeActiveSet",
        title: "Cut lobby",
        body: { setId: "diner_lobby" },
      },
      {
        id: mergeBeatId,
        sceneId,
        kind: "narration",
        title: "Merge",
        body: { text: "Together." },
      },
    ],
    edges: {
      ...base.edges,
      beat: [
        ...base.edges.beat,
        { id: "edge_entry_booth", fromBeatId: entryBeatId, toBeatId: cutBoothId },
        { id: "edge_entry_lobby", fromBeatId: entryBeatId, toBeatId: cutLobbyId },
        { id: "edge_booth_merge", fromBeatId: cutBoothId, toBeatId: mergeBeatId },
        { id: "edge_lobby_merge", fromBeatId: cutLobbyId, toBeatId: mergeBeatId },
      ],
    },
    libraries: {
      ...base.libraries,
      sets: [
        { id: "diner_lobby", name: "Lobby" },
        { id: "booth_closeup", name: "Booth" },
      ],
    },
  });
}

describe("defaultSetIdForAuthoring", () => {
  it("returns scene activeSetId when no upstream changeActiveSet", () => {
    const doc = sceneWithCutChain();
    expect(defaultSetIdForAuthoring(doc, doc.entry.sceneId, doc.entry.beatId)).toBe(
      "diner_lobby",
    );
  });

  it("prefers nearest upstream changeActiveSet body.setId over scene active on a single path", () => {
    const doc = sceneWithCutChain();
    expect(defaultSetIdForAuthoring(doc, doc.entry.sceneId, "beat_after_cut")).toBe(
      "booth_closeup",
    );
  });

  it("returns the same default Set when parallel paths agree at a merge", () => {
    const base = sceneWithMergeDisagreement();
    const doc = parseStoryDocument({
      ...base,
      beats: base.beats.map((beat) =>
        beat.id === "beat_cut_lobby"
          ? {
              ...beat,
              kind: "changeActiveSet" as const,
              body: { setId: "booth_closeup" },
            }
          : beat,
      ),
    });
    expect(defaultSetIdForAuthoring(doc, doc.entry.sceneId, "beat_merge")).toBe(
      "booth_closeup",
    );
  });

  it("returns null when parallel paths disagree at a merge", () => {
    const doc = sceneWithMergeDisagreement();
    expect(defaultSetIdForAuthoring(doc, doc.entry.sceneId, "beat_merge")).toBeNull();
    expect(
      resolveDefaultSetForAuthoring(doc, doc.entry.sceneId, "beat_merge").status,
    ).toBe("disagreement");
  });

  it("treats path cap exceeded like disagreement without crashing", () => {
    const base = createMinimalStoryDocument({ storyId: "story_path_cap" });
    const sceneId = base.entry.sceneId;
    const entryBeatId = base.entry.beatId;
    const mergeBeatId = "beat_merge_cap";

    const beats = [...base.beats];
    const edges = [...base.edges.beat];
    for (let index = 0; index < 3; index += 1) {
      const midId = `beat_branch_${index}`;
      beats.push(
        testStoryBeat({
          id: midId,
          sceneId,
          kind: "narration",
          title: `Branch ${index}`,
          body: { text: "x" },
        }),
      );
      edges.push({
        id: `edge_entry_${index}`,
        fromBeatId: entryBeatId,
        toBeatId: midId,
      });
      edges.push({ id: `edge_${index}_merge`, fromBeatId: midId, toBeatId: mergeBeatId });
    }
    beats.push(
      testStoryBeat({
        id: mergeBeatId,
        sceneId,
        kind: "narration",
        title: "Merge",
        body: { text: "m" },
      }),
    );

    const doc = parseStoryDocument({
      ...base,
      scenes: [
        {
          ...base.scenes[0],
          attachedSetIds: ["diner_lobby"],
          activeSetId: "diner_lobby",
        },
      ],
      beats,
      edges: { ...base.edges, beat: edges },
      libraries: {
        ...base.libraries,
        sets: [{ id: "diner_lobby", name: "Lobby" }],
      },
    });

    const enumResult = enumerateEntryPaths(doc, sceneId, mergeBeatId, 2);
    expect(enumResult.capExceeded).toBe(true);
    expect(
      resolveDefaultSetForAuthoring(doc, sceneId, mergeBeatId, 2).status,
    ).toBe("cap_exceeded");
    expect(defaultSetIdForAuthoring(doc, sceneId, mergeBeatId)).toBe("diner_lobby");

    const capValidation = storyValidationService.validate(doc);
    const capIssue = capValidation.warnings.find(
      (issue) => issue.code === "DEFAULT_SET_PATH_ENUM_CAP_EXCEEDED",
    );
    expect(capIssue).toBeUndefined();

    const forcedCapDoc = parseStoryDocument({
      ...doc,
      beats: [
        ...doc.beats.filter((beat) => beat.id !== mergeBeatId),
        ...Array.from({ length: 65 }, (_, index) =>
          testStoryBeat({
            id: `beat_branch_extra_${index}`,
            sceneId,
            kind: "narration",
            title: `Extra ${index}`,
            body: { text: "x" },
          }),
        ),
        testStoryBeat({
          id: mergeBeatId,
          sceneId,
          kind: "narration",
          title: "Merge",
          body: { text: "m" },
        }),
      ],
      edges: {
        ...doc.edges,
        beat: [
          ...doc.edges.beat.filter((edge) => edge.toBeatId !== mergeBeatId),
          ...Array.from({ length: 65 }, (_, index) => ({
            id: `edge_extra_${index}`,
            fromBeatId: entryBeatId,
            toBeatId: `beat_branch_extra_${index}`,
          })),
          ...Array.from({ length: 65 }, (_, index) => ({
            id: `edge_extra_merge_${index}`,
            fromBeatId: `beat_branch_extra_${index}`,
            toBeatId: mergeBeatId,
          })),
        ],
      },
    });

    const validation = storyValidationService.validate(forcedCapDoc);
    expect(
      validation.warnings.some(
        (issue) => issue.code === "DEFAULT_SET_PATH_ENUM_CAP_EXCEEDED",
      ),
    ).toBe(true);
    expect(isStoryPlayReady(validation)).toBe(false);
  });
});

describe("default set merge validation and play-ready", () => {
  it("emits MERGE_DEFAULT_SET_DISAGREEMENT for merge beats with disagreeing paths", () => {
    const doc = sceneWithMergeDisagreement();
    const validation = storyValidationService.validate(doc);
    expect(
      validation.warnings.some((issue) => issue.code === "MERGE_DEFAULT_SET_DISAGREEMENT"),
    ).toBe(true);
    expect(isStoryPlayReady(validation)).toBe(false);
  });

  it("does not block play-ready for agreeing merge paths when sets are otherwise valid", () => {
    const base = sceneWithMergeDisagreement();
    const doc = parseStoryDocument({
      ...base,
      beats: base.beats.map((beat) =>
        beat.id === "beat_cut_lobby"
          ? {
              ...beat,
              kind: "changeActiveSet" as const,
              body: { setId: "booth_closeup" },
            }
          : beat,
      ),
      scenes: [
        {
          ...base.scenes[0],
          attachedSetIds: ["diner_lobby", "booth_closeup"],
          activeSetId: "diner_lobby",
        },
      ],
    });
    const validation = storyValidationService.validate(doc);
    expect(
      validation.warnings.some((issue) => issue.code === "MERGE_DEFAULT_SET_DISAGREEMENT"),
    ).toBe(false);
    expect(
      validation.warnings.some(
        (issue) => issue.code === "DEFAULT_SET_PATH_ENUM_CAP_EXCEEDED",
      ),
    ).toBe(false);
  });

  it("uses DEFAULT_SET_PATH_ENUM_CAP as product default", () => {
    expect(DEFAULT_SET_PATH_ENUM_CAP).toBe(64);
  });
});