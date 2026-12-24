/** @vitest-environment node */
import { describe, expect, it } from "vitest";

import { createTestMinimalStoryDocument } from "./story-document-types.js";
import {
  createCharacterAndAttach,
  createSetAndAttach,
  isCharacterPresentOnSetAtPlayStart,
  setCharacterSetPlayStartPresence,
  setSceneActiveSet,
} from "./story-graph-mutations.js";

describe("character set play-start mutations", () => {
  const base = createTestMinimalStoryDocument("story_play_start");
  const sceneId = base.entry.sceneId;

  function withTwoSetsAndCharacter() {
    const withSets = createSetAndAttach(
      createSetAndAttach(base, sceneId, {
        name: "Diner lobby",
        id: "diner_lobby",
      }),
      sceneId,
      { name: "Booth close-up", id: "booth_closeup" },
    );
    return createCharacterAndAttach(withSets, sceneId, {
      name: "Alice",
      id: "alice",
    });
  }

  it("defaults new cast and set attachments to not present", () => {
    const doc = withTwoSetsAndCharacter();
    expect(
      isCharacterPresentOnSetAtPlayStart(doc, sceneId, "alice", "diner_lobby"),
    ).toBe(false);
    expect(
      isCharacterPresentOnSetAtPlayStart(doc, sceneId, "alice", "booth_closeup"),
    ).toBe(false);

    const withExtraSet = createSetAndAttach(doc, sceneId, {
      name: "Kitchen",
      id: "kitchen",
    });
    expect(
      isCharacterPresentOnSetAtPlayStart(withExtraSet, sceneId, "alice", "kitchen"),
    ).toBe(false);
  });

  it("toggles present for one set without clearing another set", () => {
    const doc = withTwoSetsAndCharacter();
    const presentBooth = setCharacterSetPlayStartPresence(
      doc,
      sceneId,
      "alice",
      "booth_closeup",
      true,
    );
    const presentLobby = setCharacterSetPlayStartPresence(
      presentBooth,
      sceneId,
      "alice",
      "diner_lobby",
      true,
    );

    expect(
      isCharacterPresentOnSetAtPlayStart(presentLobby, sceneId, "alice", "booth_closeup"),
    ).toBe(true);
    expect(
      isCharacterPresentOnSetAtPlayStart(presentLobby, sceneId, "alice", "diner_lobby"),
    ).toBe(true);

    const boothOnly = setCharacterSetPlayStartPresence(
      presentLobby,
      sceneId,
      "alice",
      "diner_lobby",
      false,
    );
    expect(
      isCharacterPresentOnSetAtPlayStart(boothOnly, sceneId, "alice", "booth_closeup"),
    ).toBe(true);
    expect(
      isCharacterPresentOnSetAtPlayStart(boothOnly, sceneId, "alice", "diner_lobby"),
    ).toBe(false);
  });

  it("setSceneActiveSet does not delete characterSetPlayStart", () => {
    const doc = withTwoSetsAndCharacter();
    const withPresence = setCharacterSetPlayStartPresence(
      setCharacterSetPlayStartPresence(doc, sceneId, "alice", "booth_closeup", true),
      sceneId,
      "alice",
      "diner_lobby",
      true,
    );
    const switched = setSceneActiveSet(withPresence, sceneId, "booth_closeup");
    const scene = switched.scenes.find((item) => item.id === sceneId);
    expect(scene?.activeSetId).toBe("booth_closeup");
    expect(scene?.characterSetPlayStart).toEqual({
      alice: {
        booth_closeup: { present: true },
        diner_lobby: { present: true },
      },
    });
  });

  it("new character attachment stays not present until toggled", () => {
    const doc = withTwoSetsAndCharacter();
    const withBob = createCharacterAndAttach(doc, sceneId, {
      name: "Bob",
      id: "bob",
    });
    expect(
      isCharacterPresentOnSetAtPlayStart(withBob, sceneId, "bob", "diner_lobby"),
    ).toBe(false);
  });
});