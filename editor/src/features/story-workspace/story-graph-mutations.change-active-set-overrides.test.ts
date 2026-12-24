/** @vitest-environment node */
import { describe, expect, it } from "vitest";

import { createTestMinimalStoryDocument } from "./story-document-types.js";
import {
  addBeat,
  setChangeActiveSetLocationOverride,
} from "./story-graph-mutations.js";

describe("setChangeActiveSetLocationOverride", () => {
  it("omits map key for keep-current, stores null for clear, and string for set", () => {
    let document = createTestMinimalStoryDocument();
    const sceneId = document.entry.sceneId;
    document = {
      ...document,
      scenes: document.scenes.map((scene) =>
        scene.id === sceneId
          ? { ...scene, attachedSetIds: ["stage_a"], activeSetId: "stage_a" }
          : scene,
      ),
    };
    document = addBeat(document, sceneId, "changeActiveSet", {
      beatId: "cut-1",
      createId: () => "cut-1",
    });

    document = setChangeActiveSetLocationOverride(
      document,
      "cut-1",
      "alice",
      "booth_seat",
    );
    expect(
      (document.beats.find((beat) => beat.id === "cut-1")?.body as { characterLocationOverrides?: unknown })
        .characterLocationOverrides,
    ).toEqual({ alice: "booth_seat" });

    document = setChangeActiveSetLocationOverride(document, "cut-1", "alice", null);
    expect(
      (document.beats.find((beat) => beat.id === "cut-1")?.body as { characterLocationOverrides?: unknown })
        .characterLocationOverrides,
    ).toEqual({ alice: null });

    document = setChangeActiveSetLocationOverride(document, "cut-1", "alice", undefined);
    expect(
      document.beats.find((beat) => beat.id === "cut-1")?.body,
    ).toEqual({ setId: "stage_a" });
  });
});