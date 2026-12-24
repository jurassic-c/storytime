import { createCompleteLiveSetBeatsMigrationStamp } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { isConvertedStoryDocument } from "./live-set-editor.js";
import { createTestMinimalStoryDocument } from "./story-document-types.js";
import {
  addBeat,
  addDialogLineNode,
  addInScenePath,
  moveDialogLineNode,
  removeDialogLineNode,
  reorderDialogNodes,
} from "./story-graph-mutations.js";

describe("dialog beat mutations", () => {
  function convertedDocument() {
    let document = createTestMinimalStoryDocument();
    return {
      ...document,
      authoringMeta: {
        liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
          "2026-01-01T00:00:00.000Z",
        ),
      },
    };
  }

  it("returns a document stamped complete when adding a dialog beat to a converted story", () => {
    const sceneId = "story-1_scene_1";
    const document = convertedDocument();
    const next = addBeat(document, sceneId, "dialog", {
      beatId: "dlg1",
      createId: () => "dlg1",
    });
    expect(isConvertedStoryDocument(next)).toBe(true);
    expect(next.authoringMeta?.liveSetBeatsMigration?.status).toBe("complete");
    const dialog = next.beats.find((beat) => beat.id === "dlg1");
    expect(dialog?.kind).toBe("dialog");
    expect(dialog?.body).toEqual({ nodes: [] });
  });

  it("does not stamp an unconverted story when adding a dialog beat", () => {
    const sceneId = "story-1_scene_1";
    const document = createTestMinimalStoryDocument();
    const next = addBeat(document, sceneId, "dialog", {
      beatId: "dlg_raw",
      createId: () => "dlg_raw",
    });
    expect(isConvertedStoryDocument(next)).toBe(false);
    expect(next.beats.some((beat) => beat.id === "dlg_raw")).toBe(true);
  });

  it("appends a dialog line node with a generated id", () => {
    const sceneId = "story-1_scene_1";
    let document = addBeat(convertedDocument(), sceneId, "dialog", {
      beatId: "dlg1",
      createId: () => "dlg1",
    });
    document = addDialogLineNode(document, "dlg1", { createId: () => "ln1" });
    const dialog = document.beats.find((beat) => beat.id === "dlg1");
    expect(dialog?.body).toEqual({
      nodes: [{ kind: "line", id: "ln1", text: "" }],
    });
  });

  it("connects a lines-only dialog beat with a plain default path kind", () => {
    const sceneId = "story-1_scene_1";
    const targetId = "narration_target";
    let document = addBeat(convertedDocument(), sceneId, "dialog", {
      beatId: "dlg_connect",
      createId: () => "dlg_connect",
    });
    document = addDialogLineNode(document, "dlg_connect", { createId: () => "ln1" });
    document = addBeat(document, sceneId, "narration", {
      beatId: targetId,
      createId: () => targetId,
    });
    document = addInScenePath(document, "dlg_connect", targetId, {
      edgeId: "edge_plain",
      createId: () => "edge_plain",
    });
    const edge = document.edges.beat.find((item) => item.id === "edge_plain");
    expect(edge?.kind).toBe("default");
  });

  it("reorders dialog line nodes without moving a trailing player choice", () => {
    const sceneId = "story-1_scene_1";
    let document = addBeat(convertedDocument(), sceneId, "dialog", {
      beatId: "dlg1",
      createId: () => "dlg1",
    });
    document = addDialogLineNode(document, "dlg1", { createId: () => "ln1" });
    document = addDialogLineNode(document, "dlg1", { createId: () => "ln2" });
    document = addDialogLineNode(document, "dlg1", { createId: () => "ln3" });
    document = {
      ...document,
      beats: document.beats.map((beat) => {
        if (beat.id !== "dlg1" || beat.kind !== "dialog") {
          return beat;
        }
        return {
          ...beat,
          body: {
            nodes: [
              ...(beat.body as { nodes: unknown[] }).nodes,
              {
                kind: "playerChoice",
                id: "pc1",
                speakerId: null,
                promptText: "",
              },
            ],
          },
        };
      }),
    };

    document = reorderDialogNodes(document, "dlg1", 2, 0);
    const dialog = document.beats.find((beat) => beat.id === "dlg1");
    expect(dialog?.body).toEqual({
      nodes: [
        { kind: "line", id: "ln3", text: "" },
        { kind: "line", id: "ln1", text: "" },
        { kind: "line", id: "ln2", text: "" },
        { kind: "playerChoice", id: "pc1", speakerId: null, promptText: "" },
      ],
    });
  });

  it("moves a dialog line up via node id", () => {
    const sceneId = "story-1_scene_1";
    let document = addBeat(convertedDocument(), sceneId, "dialog", {
      beatId: "dlg1",
      createId: () => "dlg1",
    });
    document = addDialogLineNode(document, "dlg1", { createId: () => "ln1" });
    document = addDialogLineNode(document, "dlg1", { createId: () => "ln2" });
    document = moveDialogLineNode(document, "dlg1", "ln2", "up");

    const dialog = document.beats.find((beat) => beat.id === "dlg1");
    expect(dialog?.body).toEqual({
      nodes: [
        { kind: "line", id: "ln2", text: "" },
        { kind: "line", id: "ln1", text: "" },
      ],
    });
  });

  it("removes a dialog line node by id", () => {
    const sceneId = "story-1_scene_1";
    let document = addBeat(convertedDocument(), sceneId, "dialog", {
      beatId: "dlg1",
      createId: () => "dlg1",
    });
    document = addDialogLineNode(document, "dlg1", { createId: () => "ln1" });
    document = addDialogLineNode(document, "dlg1", { createId: () => "ln2" });
    document = removeDialogLineNode(document, "dlg1", "ln1");

    const dialog = document.beats.find((beat) => beat.id === "dlg1");
    expect(dialog?.body).toEqual({
      nodes: [{ kind: "line", id: "ln2", text: "" }],
    });
  });
});