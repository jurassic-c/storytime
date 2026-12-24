import {
  parseStoryDocument,
  renameCharacterId,
  renameLocationId,
  renameSetId,
  type StoryDocument,
} from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { createMinimalStoryDocument } from "./minimal-story-graph-factory.js";

function locationRenameIntegrationFixture(): StoryDocument {
  const base = createMinimalStoryDocument({ storyId: "story_loc_integration" });
  const sceneId = base.entry.sceneId;
  const beatId = base.entry.beatId;
  const setId = "harbor_pier";
  const characterId = "alice";
  const locationId = "pier_rail";

  return parseStoryDocument({
    ...base,
    libraries: {
      ...base.libraries,
      characters: [{ id: characterId, name: "Alice" }],
      sets: [
        {
          id: setId,
          name: "Harbor pier",
          identity: { idOverride: false },
          locations: [
            { id: locationId, name: "Pier rail", identity: { idOverride: false } },
          ],
        },
      ],
    },
    scenes: [
      {
        ...base.scenes[0],
        attachedSetIds: [setId],
        activeSetId: setId,
        attachedCharacterIds: [characterId],
        characterSetPlayStart: {
          [characterId]: {
            [setId]: { present: true, locationId },
          },
        },
      },
    ],
    beats: [
      ...base.beats,
      {
        id: "cut_beat",
        sceneId,
        kind: "changeActiveSet",
        title: "Cut",
        body: {
          setId,
          characterLocationOverrides: { [characterId]: locationId },
        },
      },
      {
        id: "move_beat",
        sceneId,
        kind: "narration",
        title: "Move",
        body: { text: "Go" },
        reactions: [
          {
            on: "beat.entered",
            do: [
              {
                op: "enterSet",
                characterId,
                setId,
              },
              {
                op: "leaveSet",
                characterId,
                setId,
              },
              {
                op: "moveCharacterToLocation",
                characterId,
                setId,
                locationId,
              },
            ],
          },
          {
            on: "characterEnteredSetLocation",
            when: { characterId, locationId },
            do: [{ op: "revealContinue" }],
          },
        ],
      },
    ],
    edges: {
      ...base.edges,
      sceneBeat: [{ id: "edge_entry_cut", fromSceneId: sceneId, toBeatId: "cut_beat" }],
      beat: [
        { id: "edge_cut_move", fromBeatId: "cut_beat", toBeatId: "move_beat" },
        { id: "edge_entry_move", fromBeatId: beatId, toBeatId: "move_beat" },
      ],
    },
  });
}

function documentContainsId(document: StoryDocument, id: string): boolean {
  return JSON.stringify(document).includes(`"${id}"`);
}

describe("location rename integration (cross-cutting refs)", () => {
  it("rewrites all location-related refs after set, character, and location rename sequence", () => {
    const setId = "harbor_pier";
    const characterId = "alice";
    const locationId = "pier_rail";
    const nextSetId = "harbor_dock";
    const nextCharacterId = "alice_captain";
    const nextLocationId = "dock_rail";

    let document = locationRenameIntegrationFixture();

    document = renameSetId(document, setId, nextSetId);
    expect(documentContainsId(document, setId)).toBe(false);
    expect(documentContainsId(document, nextSetId)).toBe(true);

    document = renameCharacterId(document, characterId, nextCharacterId);
    expect(documentContainsId(document, characterId)).toBe(false);
    expect(documentContainsId(document, nextCharacterId)).toBe(true);

    document = renameLocationId(document, nextSetId, locationId, nextLocationId);
    expect(documentContainsId(document, locationId)).toBe(false);
    expect(documentContainsId(document, nextLocationId)).toBe(true);

    const scene = document.scenes[0];
    expect(scene?.characterSetPlayStart?.[nextCharacterId]?.[nextSetId]).toEqual({
      present: true,
      locationId: nextLocationId,
    });

    const cut = document.beats.find((beat) => beat.id === "cut_beat");
    expect(cut?.body).toEqual({
      setId: nextSetId,
      characterLocationOverrides: { [nextCharacterId]: nextLocationId },
    });

    const move = document.beats.find((beat) => beat.id === "move_beat");
    expect(move?.reactions?.[0]?.do).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          op: "moveCharacterToLocation",
          characterId: nextCharacterId,
          setId: nextSetId,
          locationId: nextLocationId,
        }),
      ]),
    );
    expect(move?.reactions?.[1]?.when).toEqual({
      characterId: nextCharacterId,
      locationId: nextLocationId,
    });

    const nestedLocation = document.libraries.sets?.[0]?.locations?.[0]?.id;
    expect(nestedLocation).toBe(nextLocationId);
  });
});