import { isPlayerOptionPath, withCompleteStamp } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import {
  createMinimalStoryDocument,
  testStoryBeat,
} from "./minimal-story-graph-factory.js";

describe("isPlayerOptionPath", () => {
  it("returns false for dialog beats in lines-only mode even when path kind is choice", () => {
    const base = withCompleteStamp(createMinimalStoryDocument({ storyId: "dlg_lines" }));
    const sceneId = base.entry.sceneId;
    const document = {
      ...base,
      beats: [
        ...base.beats,
        testStoryBeat({
          id: "dlg",
          sceneId,
          kind: "dialog",
          title: "Dialog",
          body: {
            nodes: [{ kind: "line", id: "ln1", text: "Hi" }],
          },
        }),
      ],
      edges: {
        ...base.edges,
        beat: [
          {
            id: "edge1",
            fromBeatId: "dlg",
            toBeatId: base.entry.beatId,
            kind: "choice",
            label: "X",
          },
        ],
      },
    };
    const path = document.edges.beat[0]!;
    expect(isPlayerOptionPath(document, path)).toBe(false);
  });

  it("returns true for choice beat source paths unchanged", () => {
    const base = createMinimalStoryDocument({ storyId: "choice_path" });
    const sceneId = base.entry.sceneId;
    const document = {
      ...base,
      beats: [
        ...base.beats,
        testStoryBeat({
          id: "choice_beat",
          sceneId,
          kind: "choice",
          title: "Choice",
          body: {},
        }),
      ],
      edges: {
        ...base.edges,
        beat: [
          {
            id: "edge1",
            fromBeatId: "choice_beat",
            toBeatId: base.entry.beatId,
            kind: "choice",
            label: "A",
          },
        ],
      },
    };
    const path = document.edges.beat[0]!;
    expect(isPlayerOptionPath(document, path)).toBe(true);
  });

  it("returns true for dialog beats in playerChoice mode with choice paths", () => {
    const base = withCompleteStamp(createMinimalStoryDocument({ storyId: "dlg_pc" }));
    const sceneId = base.entry.sceneId;
    const document = {
      ...base,
      beats: [
        ...base.beats,
        testStoryBeat({
          id: "dlg_pc_beat",
          sceneId,
          kind: "dialog",
          title: "Dialog choice",
          body: {
            nodes: [
              { kind: "line", id: "ln1", text: "Hi" },
              { kind: "playerChoice", id: "pc1" },
            ],
          },
        }),
      ],
      edges: {
        ...base.edges,
        beat: [
          {
            id: "edge_opt",
            fromBeatId: "dlg_pc_beat",
            toBeatId: base.entry.beatId,
            kind: "choice",
            label: "A",
          },
        ],
      },
    };
    const path = document.edges.beat[0]!;
    expect(isPlayerOptionPath(document, path)).toBe(true);
  });
});