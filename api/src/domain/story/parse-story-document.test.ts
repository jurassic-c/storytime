import {
  createCompleteLiveSetBeatsMigrationStamp,
  defaultEntityAttributeDefinitions,
  parseStoryDocument,
  parseStoryDocumentWithoutMigration,
  storyDocumentForExport,
  normalizeStoryDocumentForPersist,
} from "@storytime/schema";
import { describe, expect, it } from "vitest";

import {
  createMinimalStoryDocument,
  satisfySetPlayReadyForAllScenes,
} from "./minimal-story-graph-factory.js";

describe("parseStoryDocument", () => {
  it("migrates scene title-only payload to name", () => {
    const base = createMinimalStoryDocument({ storyId: "story-parse" });
    const legacyScene = {
      id: base.scenes[0]!.id,
      title: "Harbor Watch",
      entryBeatId: base.entry.beatId,
    };
    const raw = {
      ...base,
      scenes: [legacyScene],
    };
    delete (raw.scenes[0] as { name?: string }).name;

    const parsed = parseStoryDocument(raw);
    expect(parsed.scenes[0]?.name).toBe("Harbor Watch");
  });

  it("defaults entityAttributeDefinitions including empty character and location definitions", () => {
    const base = createMinimalStoryDocument({ storyId: "story-defs" });
    const { entityAttributeDefinitions: _defs, ...withoutDefs } = base;

    const parsed = parseStoryDocument(withoutDefs);
    expect(parsed.entityAttributeDefinitions).toEqual(
      defaultEntityAttributeDefinitions(),
    );
  });

  it("defaults libraries.characters and scene attachedCharacterIds when missing", () => {
    const base = createMinimalStoryDocument({ storyId: "story-char-defaults" });
    const { libraries, ...withoutCharLibrary } = base;
    const { characters: _characters, ...librariesWithoutCharacters } = libraries;
    const scene = base.scenes[0]!;
    const { attachedCharacterIds: _attached, ...sceneWithoutAttachments } = scene;

    const parsed = parseStoryDocument({
      ...withoutCharLibrary,
      libraries: librariesWithoutCharacters,
      scenes: [sceneWithoutAttachments],
    });

    expect(parsed.libraries.characters).toEqual([]);
    expect(parsed.scenes[0]?.attachedCharacterIds).toEqual([]);
  });

  it("drops non-record junk from libraries.characters and preserves passthrough fields", () => {
    const base = createMinimalStoryDocument({ storyId: "story-char-junk" });
    const parsed = parseStoryDocument({
      ...base,
      libraries: {
        ...base.libraries,
        characters: [
          null,
          "legacy",
          { id: "alice", name: "Alice", assetRefs: { portrait: "p1" } },
        ],
      },
    });

    expect(parsed.libraries.characters).toEqual([
      { id: "alice", name: "Alice", assetRefs: { portrait: "p1" }, identity: { idOverride: false } },
    ]);
  });

  it("rejects invalid character records after normalize", () => {
    const base = createMinimalStoryDocument({ storyId: "story-char-invalid" });
    expect(() =>
      parseStoryDocument({
        ...base,
        libraries: {
          ...base.libraries,
          characters: [{ name: "Missing id" }],
        },
      }),
    ).toThrow();
  });

  it("parses nested locations on sets with identity defaults", () => {
    const base = satisfySetPlayReadyForAllScenes(
      createMinimalStoryDocument({ storyId: "story-loc-parse" }),
    );
    const setId = base.libraries.sets![0]!.id;
    const parsed = parseStoryDocument({
      ...base,
      libraries: {
        ...base.libraries,
        sets: [
          {
            ...base.libraries.sets![0]!,
            locations: [
              { id: "pier_rail", name: "Pier rail" },
              { id: "bait_shack", name: "Bait shack entrance" },
            ],
          },
        ],
      },
    });

    const set = parsed.libraries.sets.find((item) => item.id === setId);
    expect(set?.locations).toEqual([
      {
        id: "pier_rail",
        name: "Pier rail",
        identity: { idOverride: false },
      },
      {
        id: "bait_shack",
        name: "Bait shack entrance",
        identity: { idOverride: false },
      },
    ]);
  });

  it("persisted export snapshot retains nested locations and frozen stage event names (BR-19)", () => {
    const base = satisfySetPlayReadyForAllScenes(
      createMinimalStoryDocument({ storyId: "story-loc-export" }),
    );
    const setId = base.libraries.sets![0]!.id;
    const sceneId = base.entry.sceneId;
    const parsed = parseStoryDocumentWithoutMigration({
      ...base,
      libraries: {
        ...base.libraries,
        sets: [
          {
            ...base.libraries.sets![0]!,
            locations: [{ id: "pier_rail", name: "Pier rail" }],
          },
        ],
      },
      scenes: [
        {
          ...base.scenes[0],
          characterSetPlayStart: {
            alice: { [setId]: { present: true, locationId: "pier_rail" } },
          },
        },
      ],
      beats: [
        {
          ...base.beats[0]!,
          reactions: [
            {
              on: "characterEnteredSet",
              do: [{ op: "revealContinue" }],
            },
            {
              on: "characterLeftSet",
              do: [{ op: "revealContinue" }],
            },
            {
              on: "characterEnteredSetLocation",
              when: { locationId: "pier_rail" },
              do: [{ op: "revealContinue" }],
            },
          ],
        },
        {
          id: "cut_export",
          sceneId,
          kind: "changeActiveSet",
          title: "Cut",
          body: { setId },
        },
      ],
    });

    const exported = JSON.stringify(storyDocumentForExport(parsed));
    expect(exported).toContain('"locations"');
    expect(exported).toContain('"characterSetPlayStart"');
    expect(exported).toContain('"changeActiveSet"');
    expect(exported).toContain("characterEnteredSet");
    expect(exported).toContain("characterLeftSet");
    expect(exported).toContain("characterEnteredSetLocation");
  });

  it("round-trips location attributeValues with location-type definitions", () => {
    const base = satisfySetPlayReadyForAllScenes(
      createMinimalStoryDocument({ storyId: "story-loc-attrs" }),
    );
    const setId = base.libraries.sets![0]!.id;
    const parsed = parseStoryDocument({
      ...base,
      entityAttributeDefinitions: {
        ...defaultEntityAttributeDefinitions(),
        location: [
          { machineName: "capacity", label: "Capacity", valueType: "integer" },
        ],
      },
      libraries: {
        ...base.libraries,
        sets: [
          {
            ...base.libraries.sets![0]!,
            locations: [
              {
                id: "pier_rail",
                name: "Pier rail",
                attributeValues: { capacity: 12 },
              },
            ],
          },
        ],
      },
    });

    const location = parsed.libraries.sets
      .find((item) => item.id === setId)
      ?.locations?.find((item) => item.id === "pier_rail");
    expect(location?.attributeValues).toEqual({ capacity: 12 });
    expect(parsed.entityAttributeDefinitions.location).toEqual([
      { machineName: "capacity", label: "Capacity", valueType: "integer" },
    ]);
  });

  it("defaults libraries.sets and scene attachedSetIds when missing", () => {
    const base = createMinimalStoryDocument({ storyId: "story-sets-defaults" });
    const { libraries, ...withoutSetLibrary } = base;
    const { sets: _sets, ...librariesWithoutSets } = libraries;
    const scene = base.scenes[0]!;
    const { attachedSetIds: _attached, ...sceneWithoutAttachments } = scene;

    const parsed = parseStoryDocument({
      ...withoutSetLibrary,
      libraries: librariesWithoutSets,
      scenes: [sceneWithoutAttachments],
    });

    expect(parsed.libraries.sets).toEqual([]);
    expect(parsed.scenes[0]?.attachedSetIds).toEqual([]);
  });

  it("accepts enterSet and leaveSet reaction actions", () => {
    const base = satisfySetPlayReadyForAllScenes(
      createMinimalStoryDocument({ storyId: "story_enter_leave_parse" }),
    );
    const beatId = base.entry.beatId;
    const setId = base.scenes[0]!.attachedSetIds![0]!;

    const parsed = parseStoryDocumentWithoutMigration({
      ...base,
      libraries: {
        ...base.libraries,
        characters: [{ id: "bob", name: "Bob", identity: { idOverride: false } }],
      },
      beats: base.beats.map((beat) =>
        beat.id === beatId
          ? {
              ...beat,
              reactions: [
                {
                  on: "beat.entered",
                  do: [{ op: "enterSet", characterId: "bob", setId }],
                },
                {
                  on: "characterLeftSet",
                  when: { characterId: "bob", setId },
                  do: [{ op: "leaveSet", characterId: "bob", setId }],
                },
              ],
            }
          : beat,
      ),
    });

    const entry = parsed.beats.find((beat) => beat.id === beatId);
    expect(entry?.reactions?.[0]?.do[0]).toEqual({
      op: "enterSet",
      characterId: "bob",
      setId,
    });
  });

  it("accepts moveCharacterToLocation reaction actions", () => {
    const base = satisfySetPlayReadyForAllScenes(
      createMinimalStoryDocument({ storyId: "story_move_parse" }),
    );
    const beatId = base.entry.beatId;
    const setId = base.scenes[0]!.attachedSetIds![0]!;

    const parsed = parseStoryDocumentWithoutMigration({
      ...base,
      libraries: {
        ...base.libraries,
        characters: [{ id: "bob", name: "Bob", identity: { idOverride: false } }],
        sets: base.libraries.sets?.map((set) =>
          set.id === setId
            ? {
                ...set,
                locations: [{ id: "counter", name: "Counter", identity: { idOverride: false } }],
              }
            : set,
        ),
      },
      beats: base.beats.map((beat) =>
        beat.id === beatId
          ? {
              ...beat,
              reactions: [
                {
                  on: "characterEnteredSetLocation",
                  when: { characterId: "bob", locationId: "counter" },
                  do: [
                    {
                      op: "moveCharacterToLocation",
                      characterId: "bob",
                      setId,
                      locationId: "counter",
                    },
                  ],
                },
              ],
            }
          : beat,
      ),
    });

    const entry = parsed.beats.find((beat) => beat.id === beatId);
    expect(entry?.reactions?.[0]?.do[0]).toEqual({
      op: "moveCharacterToLocation",
      characterId: "bob",
      setId,
      locationId: "counter",
    });
  });

  it("retains authoringMeta through parse and persist normalize", () => {
    const base = createMinimalStoryDocument({ storyId: "story-meta" });
    const raw = {
      ...base,
      authoringMeta: {
        liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
          "2026-06-01T00:00:00.000Z",
        ),
      },
    };
    const parsed = parseStoryDocument(raw);
    expect(parsed.authoringMeta?.liveSetBeatsMigration?.status).toBe("complete");
    const persisted = normalizeStoryDocumentForPersist(
      parsed as unknown as Record<string, unknown>,
    ) as typeof parsed;
    expect(persisted.authoringMeta?.liveSetBeatsMigration?.convertedAt).toBe(
      "2026-06-01T00:00:00.000Z",
    );
  });

  it("strips deprecated entity title on persist normalize", () => {
    const parsed = parseStoryDocument(
      createMinimalStoryDocument({ storyId: "story-persist" }),
    );
    const withTitles = {
      ...parsed,
      scenes: parsed.scenes.map((scene) => ({ ...scene, title: scene.name })),
    };
  const persisted = normalizeStoryDocumentForPersist(
      withTitles as Record<string, unknown>,
    ) as typeof withTitles;
    expect(persisted.scenes[0]).not.toHaveProperty("title");
    expect(persisted.scenes[0]?.name).toBe(parsed.scenes[0]?.name);
  });
});