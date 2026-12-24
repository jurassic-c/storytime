/** @vitest-environment node */
import { describe, expect, it } from "vitest";

import { createTestMinimalStoryDocument } from "./story-document-types.js";
import {
  getActSceneLayout,
  getBeatLayout,
  getBeatPathAnchors,
  pruneBeatPathAnchors,
  removeBeatPathAnchors,
  setBeatPathAnchors,
  withActSceneLayout,
} from "./editor-layout.js";
import { addBeat as addStoryBeat } from "./story-graph-mutations.js";

describe("editor-layout beat positions", () => {
  it("stores explicit position when addBeat options include position", () => {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    const doc = addStoryBeat(base, sceneId, "narration", {
      beatId: "new-beat",
      createId: () => "new-beat",
      position: { x: 450, y: 280 },
    });
    expect(getBeatLayout(doc, sceneId)["new-beat"]).toEqual({ x: 450, y: 280 });
  });

  it("uses index grid fallback when addBeat position is omitted", () => {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    const doc = addStoryBeat(base, sceneId, "narration", {
      beatId: "new-beat",
      createId: () => "new-beat",
    });
    expect(getBeatLayout(doc, sceneId)["new-beat"]).toEqual({ x: 320, y: 240 });
  });

  it("persists actScene layout under clientHints.editor.layout", () => {
    const base = createTestMinimalStoryDocument();
    const withLayout = withActSceneLayout(base, {
      [base.acts[0]!.id]: { x: 40, y: 200 },
    });
    expect(getActSceneLayout(withLayout)).toEqual({
      [base.acts[0]!.id]: { x: 40, y: 200 },
    });
  });
});

describe("editor-layout beat path anchors", () => {
  it("round-trips anchors under clientHints.editor.layout.beatPath", () => {
    const base = createTestMinimalStoryDocument();
    const withAnchors = setBeatPathAnchors(base, "path-1", {
      from: "s",
      to: "n",
    });
    expect(getBeatPathAnchors(withAnchors)).toEqual({
      "path-1": { from: "s", to: "n" },
    });
  });

  it("preserves existing beat layout and other clientHints when setting anchors", () => {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    let doc = addStoryBeat(base, sceneId, "narration", {
      beatId: "beat-b",
      createId: () => "beat-b",
      position: { x: 10, y: 20 },
    });
    doc = {
      ...doc,
      clientHints: {
        ...doc.clientHints,
        other: { preserved: true },
      },
    };
    const next = setBeatPathAnchors(doc, "path-x", { from: "e", to: "w" });
    expect(getBeatLayout(next, sceneId)["beat-b"]).toEqual({ x: 10, y: 20 });
    expect((next.clientHints as { other?: { preserved: boolean } }).other).toEqual({
      preserved: true,
    });
  });

  it("ignores invalid stored anchor values", () => {
    const base = createTestMinimalStoryDocument();
    const doc: typeof base = {
      ...base,
      clientHints: {
        editor: {
          layout: {
            beatPath: {
              good: { from: "e", to: "w" },
              bad: { from: "north", to: "w" },
            },
          },
        },
      },
    };
    expect(getBeatPathAnchors(doc)).toEqual({
      good: { from: "e", to: "w" },
    });
  });

  it("removes anchor entries by path id", () => {
    const base = createTestMinimalStoryDocument();
    let doc = setBeatPathAnchors(base, "path-1", { from: "e", to: "w" });
    doc = setBeatPathAnchors(doc, "path-2", { from: "s", to: "n" });
    const next = removeBeatPathAnchors(doc, "path-1");
    expect(getBeatPathAnchors(next)).toEqual({
      "path-2": { from: "s", to: "n" },
    });
  });

  it("prunes anchors whose path id is absent from edges.beat", () => {
    const base = createTestMinimalStoryDocument();
    let doc = setBeatPathAnchors(base, "orphan-path", { from: "e", to: "w" });
    doc = setBeatPathAnchors(doc, "still-there", { from: "s", to: "n" });
    doc = {
      ...doc,
      edges: {
        ...doc.edges,
        beat: [{ id: "still-there", fromBeatId: "a", toBeatId: "b" }],
      },
    };
    const next = pruneBeatPathAnchors(doc);
    expect(getBeatPathAnchors(next)).toEqual({
      "still-there": { from: "s", to: "n" },
    });
  });
});