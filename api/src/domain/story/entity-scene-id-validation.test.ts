import { parseStoryDocument } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { createMinimalStoryDocument } from "./minimal-story-graph-factory.js";
import { validateSceneEntityIds } from "./entity-scene-id-validation.js";

describe("validateSceneEntityIds", () => {
  it("reports INVALID_ENTITY_ID for bad scene id pattern", () => {
    const base = createMinimalStoryDocument({ storyId: "story-id" });
    const document = parseStoryDocument({
      ...base,
      scenes: [{ ...base.scenes[0], id: "Bad-ID" }],
    });
    const errors = validateSceneEntityIds(document);
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "INVALID_ENTITY_ID" }),
      ]),
    );
  });

  it("reports DUPLICATE_ENTITY_ID for duplicate scene ids", () => {
    const base = createMinimalStoryDocument({ storyId: "story-dup" });
    const scene = base.scenes[0]!;
    const document = parseStoryDocument({
      ...base,
      scenes: [scene, { ...scene, name: "Copy" }],
    });
    const errors = validateSceneEntityIds(document);
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "DUPLICATE_ENTITY_ID" }),
      ]),
    );
  });
});