import { describe, expect, it } from "vitest";

import {
  createLocationOnSet,
  createSetAndAttach,
  deleteLocationFromSet,
  setLocationMachineId,
  setLocationName,
} from "./story-graph-mutations.js";

function baseDocument() {
  return createSetAndAttach(
    {
      formatVersion: 1,
      id: "s1",
      title: "T",
      version: "1",
      entry: { actId: "a", sceneId: "sc", beatId: "b" },
      acts: [],
      scenes: [{ id: "sc", title: "Scene", entryBeatId: "b", attachedSetIds: [] }],
      beats: [],
      edges: { actScene: [], sceneBeat: [], beat: [] },
      libraries: {
        characters: [],
        attributes: [],
        objects: [],
        plotElements: [],
        locations: [],
        sets: [],
        flags: [],
        assets: [],
      },
      randomEncounterAllowances: [],
    },
    "sc",
    { name: "Harbor pier", id: "harbor_pier" },
  );
}

describe("location editor mutations", () => {
  it("setLocationName updates nested location name", () => {
    let doc = createLocationOnSet(baseDocument(), "harbor_pier", {
      name: "Pier rail",
      id: "pier_rail",
    });
    doc = setLocationName(doc, "harbor_pier", "pier_rail", "North rail");
    const location = doc.libraries.sets?.[0]?.locations?.[0];
    expect(location?.name).toBe("North rail");
  });

  it("setLocationMachineId renames to an id on another set and persists idOverride", () => {
    let doc = createLocationOnSet(baseDocument(), "harbor_pier", {
      name: "Pier rail",
      id: "pier_rail",
    });
    doc = createSetAndAttach(doc, "sc", { name: "Dock yard", id: "dock_yard" });
    doc = createLocationOnSet(doc, "dock_yard", { name: "Dock spot", id: "dock_only" });
    doc = setLocationMachineId(doc, "harbor_pier", "pier_rail", "dock_only", true);

    const harbor = doc.libraries.sets?.find((set) => set.id === "harbor_pier");
    const dock = doc.libraries.sets?.find((set) => set.id === "dock_yard");
    expect(harbor?.locations?.map((item) => item.id)).toEqual(["dock_only"]);
    expect(harbor?.locations?.[0]?.identity?.idOverride).toBe(true);
    expect(dock?.locations?.map((item) => item.id)).toEqual(["dock_only"]);
  });

  it("setLocationMachineId rewrites nested location id via renameLocationId", () => {
    let doc = createLocationOnSet(baseDocument(), "harbor_pier", {
      name: "Pier rail",
      id: "pier_rail",
    });
    doc = setLocationMachineId(doc, "harbor_pier", "pier_rail", "north_rail", true);
    const locations = doc.libraries.sets?.[0]?.locations ?? [];
    expect(locations.map((item) => item.id)).toEqual(["north_rail"]);
    expect(locations[0]?.identity?.idOverride).toBe(true);
  });

  it("deleteLocationFromSet removes location from parent set", () => {
    let doc = createLocationOnSet(baseDocument(), "harbor_pier", {
      name: "Pier rail",
      id: "pier_rail",
    });
    doc = deleteLocationFromSet(doc, "harbor_pier", "pier_rail");
    expect(doc.libraries.sets?.[0]?.locations).toEqual([]);
  });
});