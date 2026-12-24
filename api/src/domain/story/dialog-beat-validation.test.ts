import { withCompleteStamp } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import {
  createMinimalStoryDocument,
  testStoryBeat,
} from "./minimal-story-graph-factory.js";
import { validateDialogBeats } from "./dialog-beat-validation.js";

function dialogBeat(
  id: string,
  sceneId: string,
  nodes: Array<{ id: string; text: string }>,
) {
  return testStoryBeat({
    id,
    sceneId,
    kind: "dialog",
    title: "Dialog",
    body: {
      nodes: nodes.map((node) => ({
        kind: "line" as const,
        id: node.id,
        text: node.text,
      })),
    },
  });
}

describe("validateDialogBeats", () => {
  it("emits DIALOG_REQUIRES_CONVERTED_STORY when the document is not converted", () => {
    const base = createMinimalStoryDocument({
      storyId: "dialog_unconverted",
      stampLiveSetMigration: false,
    });
    const sceneId = base.entry.sceneId;
    const document = {
      ...base,
      beats: [...base.beats, dialogBeat("dlg", sceneId, [])],
    };
    const { errors } = validateDialogBeats(document);
    expect(errors).toEqual([
      expect.objectContaining({ code: "DIALOG_REQUIRES_CONVERTED_STORY", beatId: "dlg" }),
    ]);
  });

  it("emits EMPTY_DIALOG_LINE_TEXT for whitespace-only line text", () => {
    const base = withCompleteStamp(
      createMinimalStoryDocument({ storyId: "dialog_empty_line" }),
    );
    const sceneId = base.entry.sceneId;
    const document = {
      ...base,
      beats: [...base.beats, dialogBeat("dlg", sceneId, [{ id: "ln1", text: "   " }])],
    };
    const { errors } = validateDialogBeats(document);
    expect(errors).toEqual([
      expect.objectContaining({
        code: "EMPTY_DIALOG_LINE_TEXT",
        path: "beats/dlg/body/nodes/ln1/text",
      }),
    ]);
  });

  it("emits DIALOG_PATH_KIND_MISMATCH for lines-only dialog with a choice path", () => {
    const base = withCompleteStamp(
      createMinimalStoryDocument({ storyId: "dialog_path_kind" }),
    );
    const sceneId = base.entry.sceneId;
    const targetId = "dialog_path_kind_target";
    const document = {
      ...base,
      beats: [
        ...base.beats,
        dialogBeat("dlg", sceneId, [{ id: "ln1", text: "Hello" }]),
        testStoryBeat({
          id: targetId,
          sceneId,
          kind: "narration",
          title: "Next",
          body: { text: "Next" },
        }),
      ],
      edges: {
        ...base.edges,
        beat: [
          ...base.edges.beat,
          {
            id: "edge_choice",
            fromBeatId: "dlg",
            toBeatId: targetId,
            kind: "choice",
            label: "Bad",
          },
        ],
      },
    };
    const { errors } = validateDialogBeats(document);
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "DIALOG_PATH_KIND_MISMATCH",
          edgeId: "edge_choice",
        }),
      ]),
    );
  });

  it("passes for a valid two-line lines-only dialog beat", () => {
    const base = withCompleteStamp(
      createMinimalStoryDocument({ storyId: "dialog_valid" }),
    );
    const sceneId = base.entry.sceneId;
    const document = {
      ...base,
      beats: [
        ...base.beats,
        dialogBeat("dlg", sceneId, [
          { id: "ln1", text: "First line" },
          { id: "ln2", text: "Second line" },
        ]),
      ],
    };
    const { errors, warnings } = validateDialogBeats(document);
    expect(errors).toEqual([]);
    expect(warnings.filter((item) => item.code === "EMPTY_DIALOG_BEAT")).toEqual([]);
  });

  it("emits DIALOG_BODY_INVALID when the dialog body fails schema parse", () => {
    const base = withCompleteStamp(
      createMinimalStoryDocument({ storyId: "dialog_bad_body" }),
    );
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
          body: { nodes: "not-an-array" },
        }),
      ],
    };
    const { errors } = validateDialogBeats(document);
    expect(errors).toEqual([
      expect.objectContaining({ code: "DIALOG_BODY_INVALID", beatId: "dlg" }),
    ]);
  });

  it("emits DUPLICATE_DIALOG_NODE_ID when line ids repeat", () => {
    const base = withCompleteStamp(
      createMinimalStoryDocument({ storyId: "dialog_dup_id" }),
    );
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
            nodes: [
              { kind: "line", id: "dup", text: "One" },
              { kind: "line", id: "dup", text: "Two" },
            ],
          },
        }),
      ],
    };
    const { errors } = validateDialogBeats(document);
    expect(errors).toEqual([
      expect.objectContaining({
        code: "DUPLICATE_DIALOG_NODE_ID",
        path: "beats/dlg/body/nodes/dup",
      }),
    ]);
  });

  it("emits EMPTY_DIALOG_BEAT warning when the beat has no nodes", () => {
    const base = withCompleteStamp(
      createMinimalStoryDocument({ storyId: "dialog_empty_beat" }),
    );
    const sceneId = base.entry.sceneId;
    const document = {
      ...base,
      beats: [...base.beats, dialogBeat("dlg", sceneId, [])],
    };
    const { warnings } = validateDialogBeats(document);
    expect(warnings).toEqual([
      expect.objectContaining({ code: "EMPTY_DIALOG_BEAT", beatId: "dlg" }),
    ]);
  });
});