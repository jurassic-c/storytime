import {
  addBeat,
  addMoveCharacterStep,
  moveMoveCharacterStep,
  removeMoveCharacterStep,
  updateMoveCharacterStep,
} from "@/features/story-workspace/story-graph-mutations";
import { createTestMinimalStoryDocument } from "./story-document-types.js";
import { readMoveCharacterBody } from "@storytime/schema";
import { describe, expect, it } from "vitest";

describe("moveCharacter beat mutations", () => {
  it("adds moveCharacter beats with an empty steps body", () => {
    const sceneId = "story-1_scene_1";
    const base = createTestMinimalStoryDocument();
    const document = addBeat(base, sceneId, "moveCharacter", {
      beatId: "move-beat",
      createId: () => "move-beat",
    });
    const beat = document.beats.find((item) => item.id === "move-beat");
    expect(beat?.kind).toBe("moveCharacter");
    expect(readMoveCharacterBody(beat!).steps).toEqual([]);
  });

  it("appends move steps in order", () => {
    const sceneId = "story-1_scene_1";
    let document = addBeat(createTestMinimalStoryDocument(), sceneId, "moveCharacter", {
      beatId: "move-beat",
      createId: () => "move-beat",
    });
    document = addMoveCharacterStep(document, "move-beat", {
      op: "enterSet",
      characterId: "bob",
      setId: "lobby",
    });
    const beat = document.beats.find((item) => item.id === "move-beat");
    expect(readMoveCharacterBody(beat!).steps).toHaveLength(1);
  });

  it("reorders, updates, and removes move steps", () => {
    const sceneId = "story-1_scene_1";
    let document = addBeat(createTestMinimalStoryDocument(), sceneId, "moveCharacter", {
      beatId: "move-beat",
      createId: () => "move-beat",
    });
    document = addMoveCharacterStep(document, "move-beat", {
      op: "enterSet",
      characterId: "alice",
      setId: "lobby",
    });
    document = addMoveCharacterStep(document, "move-beat", {
      op: "leaveSet",
      characterId: "alice",
      setId: "lobby",
    });
    document = moveMoveCharacterStep(document, "move-beat", 0, "down");
    document = updateMoveCharacterStep(document, "move-beat", 1, {
      op: "enterSet",
      characterId: "bob",
      setId: "lobby",
    });
    document = removeMoveCharacterStep(document, "move-beat", 0);

    expect(readMoveCharacterBody(document.beats.find((item) => item.id === "move-beat")!).steps)
      .toEqual([{ op: "enterSet", characterId: "bob", setId: "lobby" }]);
  });
});