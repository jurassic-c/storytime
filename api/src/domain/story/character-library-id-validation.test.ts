import { parseStoryDocument } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { createMinimalStoryDocument } from "./minimal-story-graph-factory.js";
import { satisfySetPlayReadyForAllScenes } from "./minimal-story-graph-factory.js";
import { validateCharacterLibraryIds } from "./character-library-id-validation.js";

describe("validateCharacterLibraryIds", () => {
  it("reports INVALID_ENTITY_ID for bad character ids", () => {
    const base = satisfySetPlayReadyForAllScenes(
      createMinimalStoryDocument({ storyId: "story-char-ids" }),
    );
    const document = parseStoryDocument({
      ...base,
      libraries: {
        ...base.libraries,
        characters: [{ id: "Bad-ID", name: "Guard" }],
      },
    });

    expect(validateCharacterLibraryIds(document)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "INVALID_ENTITY_ID",
          path: "libraries/characters/Bad-ID/id",
        }),
      ]),
    );
  });

  it("reports DUPLICATE_ENTITY_ID", () => {
    const base = satisfySetPlayReadyForAllScenes(
      createMinimalStoryDocument({ storyId: "story-char-dup" }),
    );
    const document = parseStoryDocument({
      ...base,
      libraries: {
        ...base.libraries,
        characters: [
          { id: "alice", name: "Alice" },
          { id: "alice", name: "Alice copy" },
        ],
      },
    });

    expect(validateCharacterLibraryIds(document)).toEqual([
      expect.objectContaining({
        code: "DUPLICATE_ENTITY_ID",
        path: "libraries/characters/alice/id",
      }),
    ]);
  });
});