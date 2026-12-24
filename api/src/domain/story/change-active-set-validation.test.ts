import { parseStoryDocument, type StoryDocument } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { createMinimalStoryDocument } from "./minimal-story-graph-factory.js";
import { validateChangeActiveSetBeats } from "./change-active-set-validation.js";

function documentWithCutBeat(setId: string): StoryDocument {
  const base = createMinimalStoryDocument({ storyId: "story_cut_val" });
  const sceneId = base.entry.sceneId;
  const cutBeatId = "beat_cut";

  return parseStoryDocument({
    ...base,
    libraries: {
      ...base.libraries,
      sets: [{ id: "attached_set", name: "Attached", identity: { idOverride: false } }],
    },
    scenes: [
      {
        ...base.scenes[0],
        attachedSetIds: ["attached_set"],
        activeSetId: "attached_set",
      },
    ],
    beats: [
      ...base.beats,
      {
        id: cutBeatId,
        sceneId,
        kind: "changeActiveSet",
        title: "Cut beat",
        body: { setId },
      },
      {
        id: "beat_after_cut",
        sceneId,
        kind: "narration",
        title: "After",
        body: { text: "" },
      },
    ],
    edges: {
      ...base.edges,
      beat: [
        ...base.edges.beat,
        {
          id: "edge_cut_to_after",
          fromBeatId: cutBeatId,
          toBeatId: "beat_after_cut",
        },
      ],
    },
  });
}

describe("validateChangeActiveSetBeats", () => {
  it("warns when cut beat targets a set not attached to the scene", () => {
    const warnings = validateChangeActiveSetBeats(documentWithCutBeat("detached_set"));

    expect(warnings).toEqual([
      expect.objectContaining({
        code: "CHANGE_ACTIVE_SET_DANGLING_SET",
        beatId: "beat_cut",
        setId: "detached_set",
      }),
    ]);
  });

  it("returns no warnings when target set is attached and cut has an outgoing edge", () => {
    expect(validateChangeActiveSetBeats(documentWithCutBeat("attached_set"))).toEqual([]);
  });

  it("warns when cut beat has reactions that play will ignore", () => {
    const doc = documentWithCutBeat("attached_set");
    const cut = doc.beats.find((beat) => beat.kind === "changeActiveSet")!;
    cut.reactions = [{ on: "beat.entered", do: [{ op: "revealContinue" }] }];
    const warnings = validateChangeActiveSetBeats(doc);
    expect(warnings).toEqual([
      expect.objectContaining({ code: "CHANGE_ACTIVE_SET_REACTIONS_IGNORED" }),
    ]);
  });

  it("warns on dangling override location on target set", () => {
    const doc = documentWithCutBeat("attached_set");
    const cut = doc.beats.find((beat) => beat.kind === "changeActiveSet")!;
    cut.body = {
      setId: "attached_set",
      characterLocationOverrides: { alice: "missing_loc" },
    };
    const warnings = validateChangeActiveSetBeats(doc);
    expect(warnings).toEqual([
      expect.objectContaining({
        code: "DANGLING_LOCATION_ON_SET",
        locationId: "missing_loc",
      }),
    ]);
  });
});