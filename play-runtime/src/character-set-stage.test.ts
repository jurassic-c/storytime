import { describe, expect, it } from "vitest";

import type { StoryDocument } from "@storytime/schema";

import {
  applyChangeActiveSetSilent,
  applyMoveCharacterToLocation,
  applyPlayStartForScene,
  createCharacterSetStageState,
  isCharacterPresentOnSet,
  listOnStageCast,
  readLocationSlotOnSet,
} from "./character-set-stage.js";

function minimalPlayStartDocument(): StoryDocument {
  return {
    formatVersion: 1,
    id: "story_play_start",
    title: "Play start",
    version: "1.0.0",
    entry: { actId: "act_1", sceneId: "scene_1", beatId: "beat_entry" },
    acts: [{ id: "act_1", title: "Act I", order: 1 }],
    scenes: [
      {
        id: "scene_1",
        title: "Lobby scene",
        entryBeatId: "beat_entry",
        attachedSetIds: ["diner_lobby", "booth_closeup"],
        activeSetId: "diner_lobby",
        attachedCharacterIds: ["alice", "bob"],
        characterSetPlayStart: {
          alice: {
            diner_lobby: { present: true, locationId: "counter_stool" },
            booth_closeup: { present: true, locationId: "booth_seat" },
          },
          bob: {
            diner_lobby: { present: false },
          },
        },
      },
    ],
    beats: [
      {
        id: "beat_entry",
        sceneId: "scene_1",
        kind: "narration",
        title: "Entry",
        body: { text: "Hello." },
      },
    ],
    edges: {
      actScene: [{ id: "edge_act_scene", fromActId: "act_1", toSceneId: "scene_1" }],
      sceneBeat: [{ id: "edge_scene_beat", fromSceneId: "scene_1", toBeatId: "beat_entry" }],
      beat: [],
    },
    libraries: {
      characters: [
        { id: "alice", name: "Alice" },
        { id: "bob", name: "Bob" },
      ],
      sets: [
        {
          id: "diner_lobby",
          name: "Diner lobby",
          locations: [{ id: "counter_stool", name: "Counter stool" }],
        },
        {
          id: "booth_closeup",
          name: "Booth close-up",
          locations: [{ id: "booth_seat", name: "Booth seat" }],
        },
      ],
      attributes: [],
      objects: [],
      plotElements: [],
      locations: [],
      flags: [],
      assets: [],
    },
    randomEncounterAllowances: [],
  };
}

describe("character-set-stage", () => {
  it("loads play-start presence and slots for the entered scene", () => {
    const document = minimalPlayStartDocument();
    const state = createCharacterSetStageState();

    applyPlayStartForScene(document, "scene_1", state);

    expect(state.runtimeActiveSetId).toBe("diner_lobby");
    expect(state.presentByCharacter.get("alice")?.get("diner_lobby")).toBe(true);
    expect(state.locationSlotByCharacter.get("alice")?.get("diner_lobby")).toBe(
      "counter_stool",
    );
    expect(state.presentByCharacter.get("bob")?.get("diner_lobby")).toBe(false);
  });

  it("lists only scene cast present on the runtime active set", () => {
    const document = minimalPlayStartDocument();
    const state = createCharacterSetStageState();
    applyPlayStartForScene(document, "scene_1", state);
    const scene = document.scenes[0]!;

    const onStage = listOnStageCast(document, scene, state);

    expect(onStage).toEqual([
      {
        characterId: "alice",
        characterName: "Alice",
        locationId: "counter_stool",
        locationName: "Counter stool",
      },
    ]);
  });

  it("includes present characters without a location on stage", () => {
    const document = minimalPlayStartDocument();
    document.scenes[0]!.characterSetPlayStart = {
      alice: { diner_lobby: { present: true } },
    };
    const state = createCharacterSetStageState();
    applyPlayStartForScene(document, "scene_1", state);

    const onStage = listOnStageCast(document, document.scenes[0]!, state);

    expect(onStage).toEqual([
      {
        characterId: "alice",
        characterName: "Alice",
      },
    ]);
  });

  it("applies cut location overrides without changing presence", () => {
    const document = minimalPlayStartDocument();
    const state = createCharacterSetStageState();
    applyPlayStartForScene(document, "scene_1", state);

    applyChangeActiveSetSilent(state, "booth_closeup", {
      castCharacterIds: ["alice", "bob"],
      locationOverrides: {
        alice: null,
        bob: "booth_seat",
      },
    });

    expect(state.presentByCharacter.get("alice")?.get("booth_closeup")).toBe(true);
    expect(state.locationSlotByCharacter.get("alice")?.get("booth_closeup")).toBeUndefined();
    expect(state.locationSlotByCharacter.get("bob")?.get("booth_closeup")).toBe("booth_seat");
    expect(state.locationSlotByCharacter.get("alice")?.get("diner_lobby")).toBe(
      "counter_stool",
    );
  });

  it("omitted override keys keep prior slot on the target set", () => {
    const document = minimalPlayStartDocument();
    const state = createCharacterSetStageState();
    applyPlayStartForScene(document, "scene_1", state);

    applyChangeActiveSetSilent(state, "booth_closeup", {
      castCharacterIds: ["alice"],
      locationOverrides: {},
    });

    expect(state.locationSlotByCharacter.get("alice")?.get("booth_closeup")).toBe(
      "booth_seat",
    );
  });

  it("replaces stage maps when entering a different scene", () => {
    const document = minimalPlayStartDocument();
    document.scenes.push({
      id: "scene_2",
      title: "Back room",
      entryBeatId: "beat_s2",
      attachedSetIds: ["diner_lobby"],
      activeSetId: "diner_lobby",
      attachedCharacterIds: ["alice"],
      characterSetPlayStart: {
        alice: { diner_lobby: { present: false } },
      },
    });

    const state = createCharacterSetStageState();
    applyPlayStartForScene(document, "scene_1", state);
    applyPlayStartForScene(document, "scene_2", state);

    expect(state.presentByCharacter.get("alice")?.get("diner_lobby")).toBe(false);
    expect(state.presentByCharacter.get("bob")).toBeUndefined();
    expect(listOnStageCast(document, document.scenes[1]!, state)).toEqual([]);
  });

  it("applyMoveCharacterToLocation auto-enters and sets slot", () => {
    const state = createCharacterSetStageState();
    applyPlayStartForScene(minimalPlayStartDocument(), "scene_1", state);

    const result = applyMoveCharacterToLocation(
      state,
      "bob",
      "diner_lobby",
      "counter_stool",
    );

    expect(result).toEqual({ autoEntered: true, locationSlotChanged: true });
    expect(isCharacterPresentOnSet(state, "bob", "diner_lobby")).toBe(true);
    expect(readLocationSlotOnSet(state, "bob", "diner_lobby")).toBe("counter_stool");
  });

  it("applyMoveCharacterToLocation is a no-op emit when slot is unchanged", () => {
    const state = createCharacterSetStageState();
    applyPlayStartForScene(minimalPlayStartDocument(), "scene_1", state);

    const result = applyMoveCharacterToLocation(
      state,
      "alice",
      "diner_lobby",
      "counter_stool",
    );

    expect(result).toEqual({ autoEntered: false, locationSlotChanged: false });
  });
});