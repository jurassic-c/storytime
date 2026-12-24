import { parseStoryDocument } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { createMinimalStoryDocument } from "./minimal-story-graph-factory.js";
import { validateSetLibraryIds } from "./set-library-id-validation.js";

describe("validateSetLibraryIds", () => {
  it("reports INVALID_ENTITY_ID for non-snake_case set ids", () => {
    const base = createMinimalStoryDocument({ storyId: "story_bad_set_id" });
    const document = parseStoryDocument({
      ...base,
      libraries: {
        ...base.libraries,
        sets: [{ id: "Bad-Set", name: "Bad" }],
      },
    });

    expect(validateSetLibraryIds(document)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "INVALID_ENTITY_ID" }),
      ]),
    );
  });

  it("reports DUPLICATE_ENTITY_ID for duplicate set ids", () => {
    const base = createMinimalStoryDocument({ storyId: "story_dup_sets" });
    const document = parseStoryDocument({
      ...base,
      libraries: {
        ...base.libraries,
        sets: [
          { id: "harbor_pier", name: "Harbor pier" },
          { id: "harbor_pier", name: "Harbor pier copy" },
        ],
      },
    });

    expect(validateSetLibraryIds(document)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "DUPLICATE_ENTITY_ID", path: "libraries/sets/harbor_pier/id" }),
      ]),
    );
  });
});