import { parseStoryDocument } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import {
  createMinimalStoryDocument,
  satisfySetPlayReadyForAllScenes,
} from "./minimal-story-graph-factory.js";
import { validateLocationLibrary } from "./location-library-validation.js";

describe("validateLocationLibrary", () => {
  it("reports DUPLICATE_LOCATION_ID on the same set", () => {
    const base = satisfySetPlayReadyForAllScenes(
      createMinimalStoryDocument({ storyId: "story-loc-dup" }),
    );
    const setId = base.libraries.sets![0]!.id;
    const document = parseStoryDocument({
      ...base,
      libraries: {
        ...base.libraries,
        sets: [
          {
            ...base.libraries.sets![0]!,
            locations: [
              { id: "pier_rail", name: "Pier rail" },
              { id: "pier_rail", name: "Duplicate rail" },
            ],
          },
        ],
      },
    });

    const issues = validateLocationLibrary(document);
    expect(
      issues.some(
        (issue) =>
          issue.code === "DUPLICATE_LOCATION_ID" &&
          issue.setId === setId &&
          issue.path === `libraries/sets/${setId}/locations/pier_rail/id`,
      ),
    ).toBe(true);
    expect(
      issues.some((issue) => issue.code === "DUPLICATE_LOCATION_ID_ACROSS_SETS"),
    ).toBe(false);
  });

  it("reports DUPLICATE_LOCATION_ID_ACROSS_SETS when the same id appears on multiple sets", () => {
    const base = satisfySetPlayReadyForAllScenes(
      createMinimalStoryDocument({ storyId: "story-loc-cross-set" }),
    );
    const setId = base.libraries.sets![0]!.id;
    const document = parseStoryDocument({
      ...base,
      libraries: {
        ...base.libraries,
        sets: [
          {
            ...base.libraries.sets![0]!,
            locations: [{ id: "shared_spot", name: "Shared A" }],
          },
          {
            id: "second_stage",
            name: "Second stage",
            identity: { idOverride: false },
            locations: [{ id: "shared_spot", name: "Shared B" }],
          },
        ],
      },
    });

    const issues = validateLocationLibrary(document);
    expect(
      issues.some(
        (issue) =>
          issue.code === "DUPLICATE_LOCATION_ID_ACROSS_SETS" &&
          issue.locationId === "shared_spot" &&
          issue.setId === setId,
      ),
    ).toBe(true);
    expect(
      issues.some(
        (issue) =>
          issue.code === "DUPLICATE_LOCATION_ID" && issue.setId === setId,
      ),
    ).toBe(false);
  });

  it("reports EMPTY_ENTITY_NAME for blank location name", () => {
    const base = satisfySetPlayReadyForAllScenes(
      createMinimalStoryDocument({ storyId: "story-loc-empty" }),
    );
    const setId = base.libraries.sets![0]!.id;
    const document = parseStoryDocument({
      ...base,
      libraries: {
        ...base.libraries,
        sets: [
          {
            ...base.libraries.sets![0]!,
            locations: [{ id: "pier_rail", name: "   " }],
          },
        ],
      },
    });

    const issues = validateLocationLibrary(document);
    expect(
      issues.some(
        (issue) =>
          issue.code === "EMPTY_ENTITY_NAME" &&
          issue.setId === setId &&
          issue.locationId === "pier_rail",
      ),
    ).toBe(true);
  });
});