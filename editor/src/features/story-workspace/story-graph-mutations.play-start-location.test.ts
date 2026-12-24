/** @vitest-environment node */
import { describe, expect, it } from "vitest";

import { createTestMinimalStoryDocument } from "./story-document-types.js";
import {
  createCharacterAndAttach,
  createLocationOnSet,
  createSetAndAttach,
  getCharacterSetPlayStartLocationId,
  setCharacterSetPlayStartLocation,
  setCharacterSetPlayStartPresence,
} from "./story-graph-mutations.js";

describe("character set play-start location slots", () => {
  const base = createTestMinimalStoryDocument("story_play_start_slot");
  const sceneId = base.entry.sceneId;

  function docWithCharacterSetAndLocation() {
    let doc = createSetAndAttach(base, sceneId, {
      name: "Booth close-up",
      id: "booth_closeup",
    });
    doc = createLocationOnSet(doc, "booth_closeup", {
      name: "Booth seat",
      id: "booth_seat",
    });
    doc = createCharacterAndAttach(doc, sceneId, { name: "Alice", id: "alice" });
    doc = setCharacterSetPlayStartPresence(doc, sceneId, "alice", "booth_closeup", true);
    return doc;
  }

  it("assigns location while present and clears slot when set to null", () => {
    const doc = docWithCharacterSetAndLocation();
    const withSlot = setCharacterSetPlayStartLocation(
      doc,
      sceneId,
      "alice",
      "booth_closeup",
      "booth_seat",
    );
    expect(
      getCharacterSetPlayStartLocationId(withSlot, sceneId, "alice", "booth_closeup"),
    ).toBe("booth_seat");

    const cleared = setCharacterSetPlayStartLocation(
      withSlot,
      sceneId,
      "alice",
      "booth_closeup",
      null,
    );
    expect(
      getCharacterSetPlayStartLocationId(cleared, sceneId, "alice", "booth_closeup"),
    ).toBeUndefined();
    const scene = cleared.scenes.find((item) => item.id === sceneId);
    expect(scene?.characterSetPlayStart?.alice?.booth_closeup).toEqual({ present: true });
  });

  it("clears location when presence is turned off", () => {
    const doc = docWithCharacterSetAndLocation();
    const withSlot = setCharacterSetPlayStartLocation(
      doc,
      sceneId,
      "alice",
      "booth_closeup",
      "booth_seat",
    );
    const notPresent = setCharacterSetPlayStartPresence(
      withSlot,
      sceneId,
      "alice",
      "booth_closeup",
      false,
    );
    expect(
      getCharacterSetPlayStartLocationId(notPresent, sceneId, "alice", "booth_closeup"),
    ).toBeUndefined();
    const scene = notPresent.scenes.find((item) => item.id === sceneId);
    expect(scene?.characterSetPlayStart?.alice).toBeUndefined();
  });
});