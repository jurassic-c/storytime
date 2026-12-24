import { parseStoryDocument, renameLocationId, type StoryDocument } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { createMinimalStoryDocument } from "./minimal-story-graph-factory.js";
import { validateLocationLibrary } from "./location-library-validation.js";

function documentWithNestedLocation(): StoryDocument {
  const base = createMinimalStoryDocument({ storyId: "story_loc_rename" });
  return parseStoryDocument({
    ...base,
    libraries: {
      ...base.libraries,
      sets: [
        {
          id: "harbor_pier",
          name: "Harbor pier",
          identity: { idOverride: false },
          locations: [
            { id: "pier_rail", name: "Pier rail", identity: { idOverride: false } },
            { id: "bait_shack", name: "Bait shack", identity: { idOverride: false } },
          ],
        },
      ],
    },
  });
}

describe("renameLocationId", () => {
  it("rewrites nested libraries.sets[].locations[].id for matching set", () => {
    const before = documentWithNestedLocation();
    const after = renameLocationId(before, "harbor_pier", "pier_rail", "pier_rail_north");

    const set = after.libraries.sets?.find((item) => item.id === "harbor_pier");
    expect(set?.locations?.map((location) => location.id)).toEqual([
      "pier_rail_north",
      "bait_shack",
    ]);
    expect(set?.locations?.find((location) => location.id === "pier_rail_north")?.name).toBe(
      "Pier rail",
    );
  });

  it("does not rename when target id already exists on the same set", () => {
    const before = documentWithNestedLocation();
    const after = renameLocationId(before, "harbor_pier", "pier_rail", "bait_shack");
    const set = after.libraries.sets?.find((item) => item.id === "harbor_pier");
    expect(set?.locations?.map((location) => location.id)).toEqual(["pier_rail", "bait_shack"]);
  });

  it("renames to an id used on another set and validation warns", () => {
    const base = createMinimalStoryDocument({ storyId: "story_cross_set_rename" });
    const before = parseStoryDocument({
      ...base,
      libraries: {
        ...base.libraries,
        sets: [
          {
            id: "harbor_pier",
            name: "Harbor pier",
            identity: { idOverride: false },
            locations: [{ id: "pier_rail", name: "Pier rail", identity: { idOverride: false } }],
          },
          {
            id: "dock_yard",
            name: "Dock yard",
            identity: { idOverride: false },
            locations: [{ id: "dock_only", name: "Dock spot", identity: { idOverride: false } }],
          },
        ],
      },
    });

    const after = renameLocationId(before, "harbor_pier", "pier_rail", "dock_only");
    const harbor = after.libraries.sets?.find((item) => item.id === "harbor_pier");
    const dock = after.libraries.sets?.find((item) => item.id === "dock_yard");
    expect(harbor?.locations?.map((location) => location.id)).toEqual(["dock_only"]);
    expect(dock?.locations?.map((location) => location.id)).toEqual(["dock_only"]);
    expect(
      validateLocationLibrary(after).some(
        (issue) =>
          issue.code === "DUPLICATE_LOCATION_ID_ACROSS_SETS" &&
          issue.locationId === "dock_only",
      ),
    ).toBe(true);
  });

  it("no-ops when location is missing on set", () => {
    const before = documentWithNestedLocation();
    const after = renameLocationId(before, "harbor_pier", "missing", "new_spot");
    expect(after).toEqual(before);
  });

  it("rewrites play-start locationId for matching setId", () => {
    const base = createMinimalStoryDocument({ storyId: "story_play_start_loc_rename" });
    const before = parseStoryDocument({
      ...base,
      libraries: {
        ...base.libraries,
        sets: [
          {
            id: "harbor_pier",
            name: "Harbor pier",
            locations: [
              { id: "pier_rail", name: "Pier rail", identity: { idOverride: false } },
            ],
          },
        ],
        characters: [{ id: "alice", name: "Alice" }],
      },
      scenes: [
        {
          ...base.scenes[0],
          attachedSetIds: ["harbor_pier"],
          activeSetId: "harbor_pier",
          attachedCharacterIds: ["alice"],
          characterSetPlayStart: {
            alice: {
              harbor_pier: { present: true, locationId: "pier_rail" },
            },
          },
        },
      ],
    });

    const after = renameLocationId(before, "harbor_pier", "pier_rail", "pier_rail_north");
    const scene = after.scenes[0];
    expect(scene?.characterSetPlayStart?.alice?.harbor_pier).toEqual({
      present: true,
      locationId: "pier_rail_north",
    });
  });

  it("rewrites move reaction and listener locationId on matching set", () => {
    const base = createMinimalStoryDocument({ storyId: "story_move_loc_rename" });
    const sceneId = base.entry.sceneId;
    const beatId = base.entry.beatId;
    const before = parseStoryDocument({
      ...base,
      libraries: {
        ...base.libraries,
        characters: [{ id: "bob", name: "Bob" }],
        sets: [
          {
            id: "harbor_pier",
            name: "Harbor pier",
            locations: [{ id: "pier_rail", name: "Pier rail" }],
          },
        ],
      },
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
            }
          : beat,
      ),
    });

    const after = renameLocationId(before, "harbor_pier", "pier_rail", "pier_north");
    const entry = after.beats.find((beat) => beat.id === beatId);
    expect(entry?.reactions?.[0]?.do[0]).toEqual({
      op: "moveCharacterToLocation",
      characterId: "bob",
      setId: "harbor_pier",
      locationId: "pier_north",
    });
    expect(entry?.reactions?.[1]?.when).toEqual({ locationId: "pier_north" });
  });

  it("rewrites changeActiveSet override locationId on matching set", () => {
    const base = createMinimalStoryDocument({ storyId: "story_cut_override_rename" });
    const sceneId = base.entry.sceneId;
    const before = parseStoryDocument({
      ...base,
      libraries: {
        ...base.libraries,
        sets: [
          {
            id: "harbor_pier",
            name: "Harbor pier",
            locations: [{ id: "pier_rail", name: "Pier rail" }],
          },
        ],
      },
      beats: [
        ...base.beats,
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
    });

    const after = renameLocationId(before, "harbor_pier", "pier_rail", "pier_north");
    const cut = after.beats.find((beat) => beat.id === "cut");
    expect(cut?.body).toEqual({
      setId: "harbor_pier",
      characterLocationOverrides: { alice: "pier_north" },
    });
  });

  it("rewrites locations attribute paths on beat onEnter when location id changes", () => {
    const base = createMinimalStoryDocument({ storyId: "story_loc_effect_rename" });
    const beatId = base.entry.beatId;
    const before = parseStoryDocument({
      ...base,
      libraries: {
        ...base.libraries,
        sets: [
          {
            id: "harbor_pier",
            name: "Harbor pier",
            locations: [{ id: "pier_rail", name: "Pier rail" }],
          },
        ],
      },
      beats: base.beats.map((beat) =>
        beat.id === beatId
          ? {
              ...beat,
              onEnter: [{ op: "increment", key: "locations.pier_rail.visits", delta: 1 }],
            }
          : beat,
      ),
    });

    const after = renameLocationId(before, "harbor_pier", "pier_rail", "pier_north");
    const entry = after.beats.find((beat) => beat.id === beatId);
    expect(entry?.onEnter).toEqual([
      { op: "increment", key: "locations.pier_north.visits", delta: 1 },
    ]);
  });
});