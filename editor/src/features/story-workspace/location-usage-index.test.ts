import { describe, expect, it } from "vitest";

import {
  createCharacterAndAttach,
  createLocationOnSet,
  createSetAndAttach,
} from "./story-graph-mutations.js";
import { collectLocationUsages } from "./location-usage-index.js";

describe("collectLocationUsages", () => {
  it("returns empty list until later phases add reference indexes", () => {
    let document = createSetAndAttach(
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
      { name: "Pier", id: "harbor_pier" },
    );
    document = createLocationOnSet(document, "harbor_pier", {
      name: "Rail",
      id: "pier_rail",
    });
    expect(collectLocationUsages(document, "harbor_pier", "pier_rail")).toEqual([]);
  });

  it("lists play-start presence slots that reference the location", () => {
  const sceneId = "sc";
    let document = createSetAndAttach(
      {
        formatVersion: 1,
        id: "s1",
        title: "T",
        version: "1",
        entry: { actId: "a", sceneId, beatId: "b" },
        acts: [],
        scenes: [{ id: sceneId, title: "Scene", entryBeatId: "b", attachedSetIds: [] }],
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
      sceneId,
      {
      name: "Harbor pier",
      id: "harbor_pier",
    },
    );
    document = createLocationOnSet(document, "harbor_pier", {
      name: "Pier rail",
      id: "pier_rail",
    });
    document = createCharacterAndAttach(document, sceneId, {
      name: "Alice",
      id: "alice",
    });
    document = {
      ...document,
      scenes: document.scenes.map((scene) =>
        scene.id === sceneId
          ? {
              ...scene,
              characterSetPlayStart: {
                alice: {
                  harbor_pier: { present: true, locationId: "pier_rail" },
                },
              },
            }
          : scene,
      ),
    };

    expect(collectLocationUsages(document, "harbor_pier", "pier_rail")).toEqual([
      expect.objectContaining({
        kind: "presence-slot",
      }),
    ]);
  });

  it("lists change active set override refs on the target set", () => {
    const sceneId = "sc";
    let document = createSetAndAttach(
      {
        formatVersion: 1,
        id: "s1",
        title: "T",
        version: "1",
        entry: { actId: "a", sceneId, beatId: "b" },
        acts: [],
        scenes: [
          {
            id: sceneId,
            title: "Scene",
            entryBeatId: "b",
            attachedSetIds: [],
            attachedCharacterIds: ["alice"],
          },
        ],
        beats: [
          {
            id: "cut",
            sceneId,
            kind: "changeActiveSet",
            title: "Cut",
            body: {
              setId: "harbor_pier",
              characterLocationOverrides: { alice: "pier_rail" },
            },
          },
        ],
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
      sceneId,
      { name: "Harbor pier", id: "harbor_pier" },
    );
    document = createLocationOnSet(document, "harbor_pier", {
      name: "Pier rail",
      id: "pier_rail",
    });

    expect(collectLocationUsages(document, "harbor_pier", "pier_rail")).toEqual([
      expect.objectContaining({
        kind: "change-active-set-override",
      }),
    ]);
  });

  it("lists move reactions and location-enter listeners", () => {
    const sceneId = "sc";
    let document = createSetAndAttach(
      {
        formatVersion: 1,
        id: "s1",
        title: "T",
        version: "1",
        entry: { actId: "a", sceneId, beatId: "move_beat" },
        acts: [],
        scenes: [{ id: sceneId, title: "Scene", entryBeatId: "move_beat", attachedSetIds: [] }],
        beats: [
          {
            id: "move_beat",
            sceneId,
            kind: "narration",
            title: "Move beat",
            reactions: [
              {
                on: "beat.entered",
                do: [
                  {
                    op: "moveCharacterToLocation",
                    characterId: "alice",
                    setId: "harbor_pier",
                    locationId: "pier_rail",
                  },
                ],
              },
              {
                on: "characterEnteredSetLocation",
                when: { locationId: "pier_rail" },
                do: [{ op: "revealContinue" }],
              },
            ],
          },
        ],
        edges: { actScene: [], sceneBeat: [], beat: [] },
        libraries: {
          characters: [{ id: "alice", name: "Alice" }],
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
      sceneId,
      { name: "Harbor pier", id: "harbor_pier" },
    );
    document = createLocationOnSet(document, "harbor_pier", {
      name: "Pier rail",
      id: "pier_rail",
    });

    expect(collectLocationUsages(document, "harbor_pier", "pier_rail")).toEqual([
      expect.objectContaining({ kind: "move-reaction" }),
      expect.objectContaining({ kind: "location-enter-listener" }),
    ]);
  });

  it("does not list enter set or leave set reactions (BR-26)", () => {
    const sceneId = "sc";
    let document = createSetAndAttach(
      {
        formatVersion: 1,
        id: "s1",
        title: "T",
        version: "1",
        entry: { actId: "a", sceneId, beatId: "b" },
        acts: [],
        scenes: [{ id: sceneId, title: "Scene", entryBeatId: "b", attachedSetIds: [] }],
        beats: [
          {
            id: "b",
            sceneId,
            kind: "narration",
            title: "Beat",
            body: { text: "" },
            reactions: [
              {
                on: "beat.entered",
                do: [
                  { op: "enterSet", characterId: "alice", setId: "harbor_pier" },
                  { op: "leaveSet", characterId: "alice", setId: "harbor_pier" },
                ],
              },
            ],
          },
        ],
        edges: { actScene: [], sceneBeat: [], beat: [] },
        libraries: {
          characters: [{ id: "alice", name: "Alice" }],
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
      sceneId,
      { name: "Pier", id: "harbor_pier" },
    );
    document = createLocationOnSet(document, "harbor_pier", {
      name: "Rail",
      id: "pier_rail",
    });

    expect(collectLocationUsages(document, "harbor_pier", "pier_rail")).toEqual([]);
  });

  it("lists moveCharacter beat steps that target the location", () => {
    const sceneId = "sc";
    let document = createSetAndAttach(
      {
        formatVersion: 1,
        id: "s1",
        title: "T",
        version: "1",
        entry: { actId: "a", sceneId, beatId: "move_beat" },
        acts: [],
        scenes: [{ id: sceneId, title: "Scene", entryBeatId: "move_beat", attachedSetIds: [] }],
        beats: [
          {
            id: "move_beat",
            sceneId,
            kind: "moveCharacter",
            title: "Walk",
            body: {
              steps: [
                {
                  op: "moveCharacterToLocation",
                  characterId: "alice",
                  setId: "harbor_pier",
                  locationId: "pier_rail",
                },
              ],
            },
          },
        ],
        edges: { actScene: [], sceneBeat: [], beat: [] },
        libraries: {
          characters: [{ id: "alice", name: "Alice" }],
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
      sceneId,
      { name: "Harbor pier", id: "harbor_pier" },
    );
    document = createLocationOnSet(document, "harbor_pier", {
      name: "Pier rail",
      id: "pier_rail",
    });

    expect(collectLocationUsages(document, "harbor_pier", "pier_rail")).toEqual([
      expect.objectContaining({ kind: "move-step" }),
    ]);
  });

  it("lists Live Set characterEnteredSetLocation listener when filters", () => {
    const sceneId = "sc";
    let document = createSetAndAttach(
      {
        formatVersion: 1,
        id: "s1",
        title: "T",
        version: "1",
        entry: { actId: "a", sceneId, beatId: "hub" },
        acts: [],
        scenes: [{ id: sceneId, title: "Scene", entryBeatId: "hub", attachedSetIds: [] }],
        beats: [
          {
            id: "hub",
            sceneId,
            kind: "liveSet",
            title: "Hub",
            body: {
              listeners: [
                {
                  id: "loc_listener",
                  on: "characterEnteredSetLocation",
                  when: { setId: "harbor_pier", locationId: "pier_rail" },
                },
              ],
            },
          },
        ],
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
      sceneId,
      { name: "Harbor pier", id: "harbor_pier" },
    );
    document = createLocationOnSet(document, "harbor_pier", {
      name: "Pier rail",
      id: "pier_rail",
    });

    expect(collectLocationUsages(document, "harbor_pier", "pier_rail")).toEqual([
      expect.objectContaining({ kind: "live-set-location-listener" }),
    ]);
  });

  it("covers BR-26 usage kinds only", () => {
    const kinds = new Set(
      collectLocationUsages(
        {
          formatVersion: 1,
          id: "s",
          title: "T",
          version: "1",
          entry: { actId: "a", sceneId: "sc", beatId: "b" },
          acts: [],
          scenes: [
            {
              id: "sc",
              title: "Scene",
              entryBeatId: "b",
              characterSetPlayStart: {
                alice: { harbor_pier: { present: true, locationId: "pier_rail" } },
              },
            },
          ],
          beats: [
            {
              id: "cut",
              sceneId: "sc",
              kind: "changeActiveSet",
              title: "Cut",
              body: {
                setId: "harbor_pier",
                characterLocationOverrides: { alice: "pier_rail" },
              },
            },
            {
              id: "b",
              sceneId: "sc",
              kind: "narration",
              title: "Beat",
              body: { text: "" },
              reactions: [
                {
                  on: "beat.entered",
                  do: [
                    {
                      op: "moveCharacterToLocation",
                      characterId: "alice",
                      setId: "harbor_pier",
                      locationId: "pier_rail",
                    },
                  ],
                },
                {
                  on: "characterEnteredSetLocation",
                  when: { locationId: "pier_rail" },
                  do: [{ op: "revealContinue" }],
                },
              ],
            },
          ],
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
        "harbor_pier",
        "pier_rail",
      ).map((entry) => entry.kind),
    );
    expect(kinds).toEqual(
      new Set([
        "presence-slot",
        "change-active-set-override",
        "move-reaction",
        "location-enter-listener",
      ]),
    );
  });

  it("does not list move steps or Live Set listeners on a different set", () => {
    const sceneId = "sc";
    let document = createSetAndAttach(
      {
        formatVersion: 1,
        id: "s",
        title: "T",
        version: "1",
        entry: { actId: "a", sceneId, beatId: "move_beat" },
        acts: [],
        scenes: [{ id: sceneId, title: "Scene", entryBeatId: "move_beat", attachedSetIds: [] }],
        beats: [
          {
            id: "move_beat",
            sceneId,
            kind: "moveCharacter",
            title: "Move",
            body: {
              steps: [
                {
                  op: "moveCharacterToLocation",
                  characterId: "alice",
                  setId: "other_pier",
                  locationId: "pier_rail",
                },
              ],
            },
          },
          {
            id: "hub",
            sceneId,
            kind: "liveSet",
            title: "Hub",
            body: {
              listeners: [
                {
                  id: "loc_listener",
                  on: "characterEnteredSetLocation",
                  when: { setId: "other_pier", locationId: "pier_rail" },
                },
              ],
            },
          },
        ],
        edges: { actScene: [], sceneBeat: [], beat: [] },
        libraries: {
          characters: [{ id: "alice", name: "Alice" }],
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
      sceneId,
      { name: "Harbor pier", id: "harbor_pier" },
    );
    document = createLocationOnSet(document, "harbor_pier", {
      name: "Rail",
      id: "pier_rail",
    });

    expect(collectLocationUsages(document, "harbor_pier", "pier_rail")).toEqual([]);
  });

  it("lists Live Set listener when when.setId is omitted", () => {
    const sceneId = "sc";
    let document = createSetAndAttach(
      {
        formatVersion: 1,
        id: "s",
        title: "T",
        version: "1",
        entry: { actId: "a", sceneId, beatId: "hub" },
        acts: [],
        scenes: [{ id: sceneId, title: "Scene", entryBeatId: "hub", attachedSetIds: [] }],
        beats: [
          {
            id: "hub",
            sceneId,
            kind: "liveSet",
            title: "Hub",
            body: {
              listeners: [
                {
                  id: "loc_listener",
                  on: "characterEnteredSetLocation",
                  when: { locationId: "pier_rail" },
                },
              ],
            },
          },
        ],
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
      sceneId,
      { name: "Harbor pier", id: "harbor_pier" },
    );
    document = createLocationOnSet(document, "harbor_pier", {
      name: "Pier rail",
      id: "pier_rail",
    });

    expect(collectLocationUsages(document, "harbor_pier", "pier_rail")).toEqual([
      expect.objectContaining({ kind: "live-set-location-listener" }),
    ]);
  });

  it("covers BR-28 move-step and Live Set listener kinds", () => {
    const sceneId = "sc";
    let document = createSetAndAttach(
      {
        formatVersion: 1,
        id: "s",
        title: "T",
        version: "1",
        entry: { actId: "a", sceneId, beatId: "move_beat" },
        acts: [],
        scenes: [{ id: sceneId, title: "Scene", entryBeatId: "move_beat", attachedSetIds: [] }],
        beats: [
          {
            id: "move_beat",
            sceneId,
            kind: "moveCharacter",
            title: "Move",
            body: {
              steps: [
                {
                  op: "moveCharacterToLocation",
                  characterId: "alice",
                  setId: "harbor_pier",
                  locationId: "pier_rail",
                },
              ],
            },
          },
          {
            id: "hub",
            sceneId,
            kind: "liveSet",
            title: "Hub",
            body: {
              listeners: [
                {
                  id: "loc_listener",
                  on: "characterEnteredSetLocation",
                  when: { setId: "harbor_pier", locationId: "pier_rail" },
                },
              ],
            },
          },
        ],
        edges: { actScene: [], sceneBeat: [], beat: [] },
        libraries: {
          characters: [{ id: "alice", name: "Alice" }],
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
      sceneId,
      { name: "Pier", id: "harbor_pier" },
    );
    document = createLocationOnSet(document, "harbor_pier", {
      name: "Rail",
      id: "pier_rail",
    });

    const kinds = new Set(
      collectLocationUsages(document, "harbor_pier", "pier_rail").map((entry) => entry.kind),
    );
    expect(kinds).toEqual(new Set(["move-step", "live-set-location-listener"]));
  });
});