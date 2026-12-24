import { parseStoryDocumentWithoutMigration, renameSetId, type StoryDocument } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { createMinimalStoryDocument } from "./minimal-story-graph-factory.js";

function documentWithSetsOnTwoScenes(): StoryDocument {
  const base = createMinimalStoryDocument({ storyId: "story_set_rename" });
  const scene1Id = base.entry.sceneId;
  const scene2Id = "harbor_watch";
  const beat2Id = "harbor_watch_entry";
  const setId = "harbor_pier";

  return parseStoryDocumentWithoutMigration({
    ...base,
    libraries: {
      ...base.libraries,
      sets: [{ id: setId, name: "Harbor pier", identity: { idOverride: false } }],
    },
    scenes: [
      {
        ...base.scenes[0],
        attachedSetIds: [setId],
        activeSetId: setId,
        characterSetPlayStart: {
          alice: {
            [setId]: { present: true },
          },
        },
      },
      {
        id: scene2Id,
        name: "Harbor Watch",
        entryBeatId: beat2Id,
        attachedSetIds: [setId],
        activeSetId: setId,
        identity: { idOverride: false },
      },
    ],
    beats: [
      ...base.beats,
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
      sceneBeat: [
        ...base.edges.sceneBeat,
        {
          id: `${base.id}_edge_scene_beat_harbor`,
          fromSceneId: scene2Id,
          toBeatId: beat2Id,
        },
      ],
    },
  });
}

describe("renameSetId", () => {
  it("rewrites library entry id and scene attachedSetIds / activeSetId on all scenes", () => {
    const before = documentWithSetsOnTwoScenes();
    const after = renameSetId(before, "harbor_pier", "dock_yard");

    expect(after.libraries.sets?.map((set) => set.id)).toEqual(["dock_yard"]);
    for (const scene of after.scenes) {
      expect(scene.attachedSetIds).toEqual(["dock_yard"]);
      expect(scene.activeSetId).toBe("dock_yard");
    }
    const sceneOne = after.scenes.find((scene) => scene.id === before.entry.sceneId);
    expect(sceneOne?.characterSetPlayStart?.alice?.dock_yard).toEqual({ present: true });
    expect(sceneOne?.characterSetPlayStart?.alice?.harbor_pier).toBeUndefined();
  });

  it("rewrites changeActiveSet beat body.setId", () => {
    const before = documentWithSetsOnTwoScenes();
    const sceneId = before.entry.sceneId;
    const cutBeatId = "beat_cut_active_set";
    const withCut = parseStoryDocumentWithoutMigration({
      ...before,
      beats: [
        ...before.beats,
        {
          id: cutBeatId,
          sceneId,
          kind: "changeActiveSet",
          title: "Cut",
          body: { setId: "harbor_pier" },
        },
      ],
    });

    const after = renameSetId(withCut, "harbor_pier", "dock_yard");
    const cut = after.beats.find((beat) => beat.id === cutBeatId);
    expect(cut?.body).toEqual({ setId: "dock_yard" });
  });

  it("returns document unchanged when newId already exists in library", () => {
    const before = parseStoryDocumentWithoutMigration({
      ...documentWithSetsOnTwoScenes(),
      libraries: {
        ...documentWithSetsOnTwoScenes().libraries,
        sets: [
          { id: "harbor_pier", name: "Harbor pier" },
          { id: "tavern_floor", name: "Tavern floor" },
        ],
      },
    });

    const after = renameSetId(before, "harbor_pier", "tavern_floor");

    expect(after).toBe(before);
    expect(after.libraries.sets?.map((set) => set.id).sort()).toEqual([
      "harbor_pier",
      "tavern_floor",
    ]);
  });

  it("rewrites moveCharacterToLocation setId and when.setId on reactions", () => {
    const base = createMinimalStoryDocument({ storyId: "story_move_rename_set" });
    const sceneId = base.entry.sceneId;
    const beatId = base.entry.beatId;
    const before = parseStoryDocumentWithoutMigration({
      ...base,
      libraries: {
        ...base.libraries,
        characters: [{ id: "bob", name: "Bob" }],
        sets: [
          {
            id: "diner_lobby",
            name: "Lobby",
            locations: [{ id: "stool", name: "Stool" }],
          },
          { id: "booth", name: "Booth", locations: [{ id: "seat", name: "Seat" }] },
        ],
      },
      scenes: base.scenes.map((scene) =>
        scene.id === sceneId
          ? { ...scene, attachedSetIds: ["diner_lobby", "booth"] }
          : scene,
      ),
      beats: base.beats.map((beat) =>
        beat.id === beatId
          ? {
              ...beat,
              reactions: [
                {
                  on: "beat.entered",
                  do: [
                    {
                      op: "moveCharacterToLocation",
                      characterId: "bob",
                      setId: "booth",
                      locationId: "seat",
                    },
                  ],
                },
              ],
            }
          : beat,
      ),
    });

    const after = renameSetId(before, "booth", "booth_closeup");
    const reaction = after.beats.find((beat) => beat.id === beatId)?.reactions?.[0];
    expect(reaction?.do[0]).toEqual({
      op: "moveCharacterToLocation",
      characterId: "bob",
      setId: "booth_closeup",
      locationId: "seat",
    });
  });

  it("rewrites enterSet and leaveSet action setId and when.setId on reactions", () => {
    const before = documentWithSetsOnTwoScenes();
    const sceneId = before.entry.sceneId;
    const beatId = before.entry.beatId;
    const withReactions = parseStoryDocumentWithoutMigration({
      ...before,
      beats: before.beats.map((beat) =>
        beat.id === beatId
          ? {
              ...beat,
              reactions: [
                {
                  on: "beat.entered",
                  do: [{ op: "enterSet", characterId: "alice", setId: "harbor_pier" }],
                },
                {
                  on: "characterLeftSet",
                  when: { setId: "harbor_pier" },
                  do: [{ op: "leaveSet", characterId: "alice", setId: "harbor_pier" }],
                },
              ],
            }
          : beat,
      ),
    });

    const after = renameSetId(withReactions, "harbor_pier", "dock_yard");
    const entry = after.beats.find((beat) => beat.id === beatId);
    expect(entry?.reactions?.[0]?.do[0]).toEqual({
      op: "enterSet",
      characterId: "alice",
      setId: "dock_yard",
    });
    expect(entry?.reactions?.[1]?.when).toEqual({ setId: "dock_yard" });
    expect(entry?.reactions?.[1]?.do[0]).toEqual({
      op: "leaveSet",
      characterId: "alice",
      setId: "dock_yard",
    });
  });

  it("is a no-op when oldId is not in the library", () => {
    const before = documentWithSetsOnTwoScenes();
    const after = renameSetId(before, "missing_set", "dock_yard");
    expect(after).toBe(before);
  });
});