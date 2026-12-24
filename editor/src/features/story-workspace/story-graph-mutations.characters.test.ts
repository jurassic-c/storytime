import { describe, expect, it } from "vitest";

import { createTestMinimalStoryDocument } from "./story-document-types.js";
import {
  attachCharacterToScene,
  characterAttachableCandidates,
  createCharacterAndAttach,
  detachCharacterFromScene,
  listStoryCharacters,
  sceneAttachedCharacterRows,
  setCharacterMachineId,
  setCharacterName,
} from "./story-graph-mutations.js";

function withSecondScene(document: ReturnType<typeof createTestMinimalStoryDocument>) {
  const scene2Id = `${document.id}_scene_2`;
  const beat2Id = `${scene2Id}_beat_1`;
  return {
    ...document,
    scenes: [
      ...document.scenes,
      {
        id: scene2Id,
        name: "Scene 2",
        title: "Scene 2",
        entryBeatId: beat2Id,
        attachedSetIds: [],
        identity: { idOverride: false },
      },
    ],
    beats: [
      ...document.beats,
      {
        id: beat2Id,
        sceneId: scene2Id,
        kind: "narration" as const,
        name: "Scene 2 entry",
        title: "Scene 2 entry",
        body: { text: "" },
        identity: { idOverride: false },
      },
    ],
    edges: {
      ...document.edges,
      sceneBeat: [
        ...document.edges.sceneBeat,
        {
          id: `${document.id}_edge_${scene2Id}_beat`,
          fromSceneId: scene2Id,
          toBeatId: beat2Id,
        },
      ],
    },
  };
}

describe("story-graph-mutations characters", () => {
  const base = createTestMinimalStoryDocument("story-char-mut");
  const sceneId = base.entry.sceneId;

  it("createCharacterAndAttach appends library entry and scene attachment", () => {
    const next = createCharacterAndAttach(base, sceneId, {
      name: "Alice",
      id: "alice",
    });

    expect(listStoryCharacters(next)).toEqual([
      expect.objectContaining({ id: "alice", name: "Alice" }),
    ]);
    expect(next.scenes.find((scene) => scene.id === sceneId)?.attachedCharacterIds).toEqual([
      "alice",
    ]);
    expect(sceneAttachedCharacterRows(next, sceneId)).toEqual([
      { id: "alice", character: expect.objectContaining({ id: "alice" }), isOrphan: false },
    ]);
  });

  it("setCharacterMachineId cascades scene attachments on other scenes", () => {
    const doc = withSecondScene(
      createCharacterAndAttach(base, sceneId, { name: "Alice", id: "alice" }),
    );
    const scene2Id = `${base.id}_scene_2`;
    const attached = attachCharacterToScene(doc, scene2Id, "alice");

    const next = setCharacterMachineId(attached, "alice", "alicia", true);
    expect(listStoryCharacters(next).map((character) => character.id)).toEqual(["alicia"]);
    expect(
      next.scenes.find((scene) => scene.id === sceneId)?.attachedCharacterIds,
    ).toEqual(["alicia"]);
    expect(
      next.scenes.find((scene) => scene.id === scene2Id)?.attachedCharacterIds,
    ).toEqual(["alicia"]);
  });

  it("setCharacterMachineId refuses rename when target id already exists", () => {
    const doc = createCharacterAndAttach(
      createCharacterAndAttach(base, sceneId, { name: "Alice", id: "alice" }),
      sceneId,
      { name: "Bob", id: "bob" },
    );
    const next = setCharacterMachineId(doc, "alice", "bob", true);
    expect(listStoryCharacters(next).map((character) => character.id).sort()).toEqual([
      "alice",
      "bob",
    ]);
  });

  it("setCharacterName updates the library entry", () => {
    const withAlice = createCharacterAndAttach(base, sceneId, {
      name: "Alice",
      id: "alice",
    });
    const next = setCharacterName(withAlice, "alice", "Alicia");
    expect(listStoryCharacters(next)[0]?.name).toBe("Alicia");
  });

  it("rejects duplicate character id", () => {
    const withAlice = createCharacterAndAttach(base, sceneId, {
      name: "Alice",
      id: "alice",
    });
    const duplicate = createCharacterAndAttach(withAlice, sceneId, {
      name: "Alice Two",
      id: "alice",
    });

    expect(listStoryCharacters(duplicate)).toHaveLength(1);
  });

  it("attachCharacterToScene appends in insertion order and dedupes", () => {
    const scene2Id = `${base.id}_scene_2`;
    const doc = withSecondScene(
      createCharacterAndAttach(
        createCharacterAndAttach(base, sceneId, { name: "Alice", id: "alice" }),
        sceneId,
        { name: "Bob", id: "bob" },
      ),
    );

    const attached = attachCharacterToScene(doc, scene2Id, "bob");
    expect(attached.scenes.find((scene) => scene.id === scene2Id)?.attachedCharacterIds).toEqual([
      "bob",
    ]);

    const attachedAlice = attachCharacterToScene(attached, scene2Id, "alice");
    expect(
      attachedAlice.scenes.find((scene) => scene.id === scene2Id)?.attachedCharacterIds,
    ).toEqual(["bob", "alice"]);

    const again = attachCharacterToScene(attachedAlice, scene2Id, "alice");
    expect(again).toEqual(attachedAlice);
  });

  it("detachCharacterFromScene removes scene id only and leaves library entry", () => {
    const withAlice = createCharacterAndAttach(base, sceneId, {
      name: "Alice",
      id: "alice",
    });
    const detached = detachCharacterFromScene(withAlice, sceneId, "alice");

    expect(listStoryCharacters(detached)).toHaveLength(1);
    expect(detached.scenes.find((scene) => scene.id === sceneId)?.attachedCharacterIds).toEqual(
      [],
    );
  });

  it("sceneAttachedCharacterRows preserves orphan ids and marks isOrphan", () => {
    const withAlice = createCharacterAndAttach(base, sceneId, {
      name: "Alice",
      id: "alice",
    });
    const orphaned = {
      ...withAlice,
      scenes: withAlice.scenes.map((scene) =>
        scene.id === sceneId
          ? { ...scene, attachedCharacterIds: ["alice", "missing_hero"] }
          : scene,
      ),
      libraries: {
        ...withAlice.libraries,
        characters: withAlice.libraries.characters?.filter((character) => character.id !== "alice"),
      },
    };

    expect(sceneAttachedCharacterRows(orphaned, sceneId)).toEqual([
      { id: "alice", character: null, isOrphan: true },
      { id: "missing_hero", character: null, isOrphan: true },
    ]);
  });

  it("characterAttachableCandidates excludes ids already on scene including orphans", () => {
    const doc = createCharacterAndAttach(
      createCharacterAndAttach(base, sceneId, { name: "Alice", id: "alice" }),
      sceneId,
      { name: "Bob", id: "bob" },
    );
    const withOrphan = {
      ...doc,
      scenes: doc.scenes.map((scene) =>
        scene.id === sceneId
          ? { ...scene, attachedCharacterIds: ["alice", "ghost"] }
          : scene,
      ),
    };

    expect(characterAttachableCandidates(withOrphan, sceneId).map((character) => character.id)).toEqual(
      ["bob"],
    );
  });
});