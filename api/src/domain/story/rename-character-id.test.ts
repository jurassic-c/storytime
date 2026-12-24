import { parseStoryDocument, renameCharacterId, type StoryDocument } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { createMinimalStoryDocument } from "./minimal-story-graph-factory.js";

function documentWithCharacterOnTwoScenes(): StoryDocument {
  const base = createMinimalStoryDocument({ storyId: "story_char_rename" });
  const scene1Id = base.entry.sceneId;
  const scene2Id = "harbor_watch";
  const beat2Id = "harbor_watch_entry";
  const characterId = "alice";

  return parseStoryDocument({
    ...base,
    libraries: {
      ...base.libraries,
      sets: [{ id: "diner_lobby", name: "Diner lobby" }],
      characters: [
        {
          id: characterId,
          name: "Alice",
          identity: { idOverride: false },
          attributeValues: { resolve: 3 },
        },
      ],
    },
    scenes: [
      {
        ...base.scenes[0],
        attachedCharacterIds: [characterId],
        attachedSetIds: ["diner_lobby"],
        activeSetId: "diner_lobby",
        characterSetPlayStart: {
          [characterId]: {
            diner_lobby: { present: true },
          },
        },
      },
      {
        id: scene2Id,
        name: "Harbor Watch",
        entryBeatId: beat2Id,
        attachedCharacterIds: [characterId],
        identity: { idOverride: false },
      },
    ],
    beats: [
      {
        ...base.beats[0],
        enterGates: [
          {
            op: "and",
            gates: [
              { op: "eq", source: "attribute", key: "characters.alice.resolve", value: 3 },
              { op: "gt", key: "characters.alice.resolve", value: 1 },
            ],
          },
        ],
        onEnter: [{ op: "setAttribute", key: "characters.alice.resolve", value: 5 }],
      },
      ...base.beats.slice(1),
      {
        id: beat2Id,
        sceneId: scene2Id,
        kind: "narration",
        title: "Harbor entry",
        body: { text: "" },
      },
    ],
    edges: {
      ...base.edges,
      beat: [
        ...base.edges.beat,
        {
          id: `${base.id}_edge_beat_choice`,
          fromBeatId: base.beats[0]!.id,
          toBeatId: base.beats[1]?.id ?? "beat_2",
          gates: [
            {
              op: "not",
              gate: { op: "eq", source: "attribute", key: "characters.alice.name", value: "" },
            },
          ],
          effects: [{ op: "setAttribute", key: "characters.alice.resolve", value: 10 }],
        },
      ],
      sceneBeat: [
        ...base.edges.sceneBeat,
        {
          id: `${base.id}_edge_scene_beat_harbor`,
          fromSceneId: scene2Id,
          toBeatId: beat2Id,
        },
      ],
    },
    entityAttributeDefinitions: {
      ...base.entityAttributeDefinitions,
      character: [{ machineName: "resolve", label: "Resolve", valueType: "integer" }],
    },
  });
}

describe("renameCharacterId", () => {
  it("rewrites library id, scene attachments, and compound gate/effect keys", () => {
    const before = documentWithCharacterOnTwoScenes();
    const after = renameCharacterId(before, "alice", "alicia");

    expect(after.libraries.characters?.map((c) => c.id)).toEqual(["alicia"]);
    for (const scene of after.scenes) {
      expect(scene.attachedCharacterIds).toEqual(["alicia"]);
    }
    const sceneOne = after.scenes.find((scene) => scene.id === before.entry.sceneId);
    expect(sceneOne?.characterSetPlayStart?.alicia?.diner_lobby).toEqual({
      present: true,
    });
    expect(sceneOne?.characterSetPlayStart?.alice).toBeUndefined();

    const beat = after.beats[0]!;
    const andGate = beat.enterGates?.[0];
    expect(andGate?.op).toBe("and");
    if (andGate?.op === "and") {
      expect(andGate.gates?.[0]).toEqual({
        op: "eq",
        source: "attribute",
        key: "characters.alicia.resolve",
        value: 3,
      });
      expect(andGate.gates?.[1]).toEqual({
        op: "gt",
        key: "characters.alicia.resolve",
        value: 1,
      });
    }
    expect(beat.onEnter?.[0]).toEqual({
      op: "setAttribute",
      key: "characters.alicia.resolve",
      value: 5,
    });

    const edge = after.edges.beat.find((item) => item.gates?.length);
    expect(edge?.gates?.[0]?.op).toBe("not");
    if (edge?.gates?.[0]?.op === "not" && edge.gates[0].gate?.op === "eq") {
      expect(edge.gates[0].gate.key).toBe("characters.alicia.name");
    }
    expect(edge?.effects?.[0]).toEqual({
      op: "setAttribute",
      key: "characters.alicia.resolve",
      value: 10,
    });
  });

  it("returns document unchanged when newId already exists in library", () => {
    const before = parseStoryDocument({
      ...documentWithCharacterOnTwoScenes(),
      libraries: {
        ...documentWithCharacterOnTwoScenes().libraries,
        characters: [
          { id: "alice", name: "Alice" },
          { id: "bob", name: "Bob" },
        ],
      },
    });

    const after = renameCharacterId(before, "alice", "bob");
    expect(after).toBe(before);
    expect(after.libraries.characters?.map((c) => c.id).sort()).toEqual(["alice", "bob"]);
  });

  it("is a no-op when oldId is not in the library", () => {
    const before = documentWithCharacterOnTwoScenes();
    const after = renameCharacterId(before, "missing", "alicia");
    expect(after).toBe(before);
  });

  it("rewrites moveCharacterToLocation characterId and when.characterId on reactions", () => {
    const before = documentWithCharacterOnTwoScenes();
    const beatId = before.entry.beatId;
    const withMove = parseStoryDocument({
      ...before,
      libraries: {
        ...before.libraries,
        sets: [
          {
            id: "diner_lobby",
            name: "Lobby",
            locations: [{ id: "stool", name: "Stool" }],
          },
        ],
      },
      beats: before.beats.map((beat) =>
        beat.id === beatId
          ? {
              ...beat,
              reactions: [
                {
                  on: "characterEnteredSetLocation",
                  when: { characterId: "alice", locationId: "stool" },
                  do: [
                    {
                      op: "moveCharacterToLocation",
                      characterId: "alice",
                      setId: "diner_lobby",
                      locationId: "stool",
                    },
                  ],
                },
              ],
            }
          : beat,
      ),
    });

    const after = renameCharacterId(withMove, "alice", "alicia");
    const entry = after.beats.find((beat) => beat.id === beatId);
    expect(entry?.reactions?.[0]?.when).toEqual({
      characterId: "alicia",
      locationId: "stool",
    });
    expect(entry?.reactions?.[0]?.do[0]).toEqual({
      op: "moveCharacterToLocation",
      characterId: "alicia",
      setId: "diner_lobby",
      locationId: "stool",
    });
  });

  it("rewrites enterSet and leaveSet characterId and when.characterId on reactions", () => {
    const before = documentWithCharacterOnTwoScenes();
    const beatId = before.entry.beatId;
    const withReactions = parseStoryDocument({
      ...before,
      beats: before.beats.map((beat) =>
        beat.id === beatId
          ? {
              ...beat,
              reactions: [
                {
                  on: "beat.entered",
                  do: [{ op: "enterSet", characterId: "alice", setId: "diner_lobby" }],
                },
                {
                  on: "characterEnteredSet",
                  when: { characterId: "alice" },
                  do: [{ op: "leaveSet", characterId: "alice", setId: "diner_lobby" }],
                },
              ],
            }
          : beat,
      ),
    });

    const after = renameCharacterId(withReactions, "alice", "alicia");
    const entry = after.beats.find((beat) => beat.id === beatId);
    expect(entry?.reactions?.[0]?.do[0]).toEqual({
      op: "enterSet",
      characterId: "alicia",
      setId: "diner_lobby",
    });
    expect(entry?.reactions?.[1]?.when).toEqual({ characterId: "alicia" });
    expect(entry?.reactions?.[1]?.do[0]).toEqual({
      op: "leaveSet",
      characterId: "alicia",
      setId: "diner_lobby",
    });
  });

  it("rekeys changeActiveSet override map keys", () => {
    const before = documentWithCharacterOnTwoScenes();
    const sceneId = before.entry.sceneId;
    const withCut = parseStoryDocument({
      ...before,
      beats: [
        ...before.beats,
        {
          id: "cut",
          sceneId,
          kind: "changeActiveSet",
          title: "Cut",
          body: {
            setId: "diner_lobby",
            characterLocationOverrides: { alice: null },
          },
        },
      ],
    });

    const after = renameCharacterId(withCut, "alice", "alicia");
    const cut = after.beats.find((beat) => beat.id === "cut");
    expect(cut?.body).toEqual({
      setId: "diner_lobby",
      characterLocationOverrides: { alicia: null },
    });
  });
});