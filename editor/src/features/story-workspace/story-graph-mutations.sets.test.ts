/** @vitest-environment node */
import { describe, expect, it } from "vitest";

import { createTestMinimalStoryDocument } from "./story-document-types.js";
import {
  attachSetToScene,
  createSetAndAttach,
  detachSetFromScene,
  hasValidActiveSet,
  listStorySets,
  sceneAttachedSets,
  setSceneActiveSet,
  setSetMachineId,
  setSetName,
} from "./story-graph-mutations.js";

function withSecondScene(
  document: ReturnType<typeof createTestMinimalStoryDocument>,
  scene2Id: string,
): typeof document {
  const beat2Id = `${scene2Id}_beat_1`;
  return {
    ...document,
    scenes: [
      ...document.scenes,
      {
        id: scene2Id,
        name: "Scene two",
        title: "Scene two",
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
        kind: "narration",
        name: "Scene two entry",
        title: "Scene two entry",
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

describe("story-graph-mutations sets", () => {
  const base = createTestMinimalStoryDocument("story_sets_mut");
  const sceneId = base.entry.sceneId;

  it("createSetAndAttach adds library entry, attaches, and auto-activates", () => {
    const next = createSetAndAttach(base, sceneId, {
      name: "Harbor pier",
      id: "harbor_pier",
    });

    expect(listStorySets(next)).toEqual([
      expect.objectContaining({ id: "harbor_pier", name: "Harbor pier" }),
    ]);
    const scene = next.scenes.find((item) => item.id === sceneId);
    expect(scene?.attachedSetIds).toEqual(["harbor_pier"]);
    expect(scene?.activeSetId).toBe("harbor_pier");
    expect(hasValidActiveSet(next, scene!)).toBe(true);
    expect(sceneAttachedSets(next, sceneId)).toHaveLength(1);
  });

  it("rejects duplicate set id without mutating the library", () => {
    const withSet = createSetAndAttach(base, sceneId, {
      name: "Harbor pier",
      id: "harbor_pier",
    });
    const duplicate = createSetAndAttach(withSet, sceneId, {
      name: "Harbor pier copy",
      id: "harbor_pier",
    });

    expect(duplicate).toBe(withSet);
    expect(listStorySets(duplicate)).toHaveLength(1);
  });

  it("createSetAndAttach leaves active unchanged when scene already has valid active", () => {
    const withFirst = createSetAndAttach(base, sceneId, {
      name: "Harbor pier",
      id: "harbor_pier",
    });
    const withSecond = createSetAndAttach(withFirst, sceneId, {
      name: "Foggy warehouse",
      id: "foggy_warehouse",
    });

    const scene = withSecond.scenes.find((item) => item.id === sceneId);
    expect(scene?.activeSetId).toBe("harbor_pier");
    expect(scene?.attachedSetIds).toEqual(["harbor_pier", "foggy_warehouse"]);
  });

  it("attachSetToScene appends in insertion order and no-ops when already attached", () => {
    const scene2Id = `${base.id}_scene_2`;
    const withLibrary = createSetAndAttach(withSecondScene(base, scene2Id), sceneId, {
      name: "Harbor pier",
      id: "harbor_pier",
    });

    const attached = attachSetToScene(withLibrary, scene2Id, "harbor_pier");
    const scene2 = attached.scenes.find((item) => item.id === scene2Id);
    expect(scene2?.attachedSetIds).toEqual(["harbor_pier"]);
    expect(scene2?.activeSetId).toBe("harbor_pier");

    const again = attachSetToScene(attached, scene2Id, "harbor_pier");
    expect(again).toBe(attached);
  });

  it("attachSetToScene auto-activates only when scene has no valid active", () => {
    const scene2Id = `${base.id}_scene_2`;
    const doc = withSecondScene(base, scene2Id);
    const withTwoSets = createSetAndAttach(
      createSetAndAttach(doc, sceneId, { name: "Harbor pier", id: "harbor_pier" }),
      sceneId,
      { name: "Foggy warehouse", id: "foggy_warehouse" },
    );

    const scene1 = withTwoSets.scenes.find((item) => item.id === sceneId)!;
    expect(scene1.activeSetId).toBe("harbor_pier");

    const scene2Attached = attachSetToScene(withTwoSets, scene2Id, "foggy_warehouse");
    const scene2 = scene2Attached.scenes.find((item) => item.id === scene2Id);
    expect(scene2?.attachedSetIds).toEqual(["foggy_warehouse"]);
    expect(scene2?.activeSetId).toBe("foggy_warehouse");

    const scene2Second = attachSetToScene(scene2Attached, scene2Id, "harbor_pier");
    const scene2After = scene2Second.scenes.find((item) => item.id === scene2Id);
    expect(scene2After?.attachedSetIds).toEqual(["foggy_warehouse", "harbor_pier"]);
    expect(scene2After?.activeSetId).toBe("foggy_warehouse");
  });

  it("setSceneActiveSet updates active only when set is attached", () => {
    const withTwoSets = createSetAndAttach(
      createSetAndAttach(base, sceneId, { name: "Harbor pier", id: "harbor_pier" }),
      sceneId,
      { name: "Foggy warehouse", id: "foggy_warehouse" },
    );

    const activated = setSceneActiveSet(withTwoSets, sceneId, "foggy_warehouse");
    const scene = activated.scenes.find((item) => item.id === sceneId);
    expect(scene?.activeSetId).toBe("foggy_warehouse");

    const noop = setSceneActiveSet(activated, sceneId, "not_attached");
    expect(noop).toBe(activated);
    expect(noop.scenes.find((item) => item.id === sceneId)?.activeSetId).toBe(
      "foggy_warehouse",
    );

    const same = setSceneActiveSet(activated, sceneId, "foggy_warehouse");
    expect(same).toBe(activated);
  });

  it("detachSetFromScene removes attachment and promotes first remaining when active detached", () => {
    const withTwoSets = createSetAndAttach(
      createSetAndAttach(base, sceneId, { name: "Harbor pier", id: "harbor_pier" }),
      sceneId,
      { name: "Foggy warehouse", id: "foggy_warehouse" },
    );

    const detachedInactive = detachSetFromScene(withTwoSets, sceneId, "foggy_warehouse");
    const afterInactive = detachedInactive.scenes.find((item) => item.id === sceneId);
    expect(afterInactive?.attachedSetIds).toEqual(["harbor_pier"]);
    expect(afterInactive?.activeSetId).toBe("harbor_pier");

    const detachedActive = detachSetFromScene(withTwoSets, sceneId, "harbor_pier");
    const afterActive = detachedActive.scenes.find((item) => item.id === sceneId);
    expect(afterActive?.attachedSetIds).toEqual(["foggy_warehouse"]);
    expect(afterActive?.activeSetId).toBe("foggy_warehouse");
  });

  it("detachSetFromScene clears active when removing the last attachment", () => {
    const withSet = createSetAndAttach(base, sceneId, {
      name: "Harbor pier",
      id: "harbor_pier",
    });

    const detached = detachSetFromScene(withSet, sceneId, "harbor_pier");
    const scene = detached.scenes.find((item) => item.id === sceneId);
    expect(scene?.attachedSetIds).toEqual([]);
    expect(scene?.activeSetId).toBeUndefined();
    expect(listStorySets(detached)).toHaveLength(1);
  });

  it("detachSetFromScene no-ops when set is not attached", () => {
    const withSet = createSetAndAttach(base, sceneId, {
      name: "Harbor pier",
      id: "harbor_pier",
    });
    const detached = detachSetFromScene(withSet, sceneId, "missing_set");
    expect(detached).toBe(withSet);
  });

  it("setSetName updates the library entry", () => {
    const withSet = createSetAndAttach(base, sceneId, {
      name: "Harbor pier",
      id: "harbor_pier",
    });
    const next = setSetName(withSet, "harbor_pier", "Dockside");
    expect(next.libraries.sets?.[0]?.name).toBe("Dockside");
  });

  it("setSetMachineId cascades scene attachments on other scenes", () => {
    const scene2Id = "scene_two";
    let doc = createSetAndAttach(withSecondScene(base, scene2Id), sceneId, {
      name: "Harbor pier",
      id: "harbor_pier",
    });
    doc = attachSetToScene(doc, scene2Id, "harbor_pier");
    const next = setSetMachineId(doc, "harbor_pier", "dock_yard", true);
    expect(next.libraries.sets?.map((set) => set.id)).toEqual(["dock_yard"]);
    expect(next.scenes.find((item) => item.id === sceneId)?.attachedSetIds).toEqual([
      "dock_yard",
    ]);
    expect(next.scenes.find((item) => item.id === scene2Id)?.activeSetId).toBe("dock_yard");
  });

  it("setSetMachineId refuses rename when target id already exists", () => {
    const withSets = createSetAndAttach(
      createSetAndAttach(base, sceneId, { name: "Harbor pier", id: "harbor_pier" }),
      sceneId,
      { name: "Tavern floor", id: "tavern_floor" },
    );
    const next = setSetMachineId(withSets, "harbor_pier", "tavern_floor", true);
    expect(next.libraries.sets?.map((set) => set.id).sort()).toEqual([
      "harbor_pier",
      "tavern_floor",
    ]);
  });
});