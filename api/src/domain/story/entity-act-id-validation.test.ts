import { describe, expect, it } from "vitest";

import { createMinimalStoryDocument } from "./minimal-story-graph-factory.js";
import { validateActEntityIds } from "./entity-act-id-validation.js";

describe("validateActEntityIds", () => {
  it("reports INVALID_ENTITY_ID for invalid act ids", () => {
    const document = createMinimalStoryDocument({ storyId: "story_act_val" });
    document.acts[0]!.id = "Not-Valid";
    const issues = validateActEntityIds(document);
    expect(issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "INVALID_ENTITY_ID" }),
      ]),
    );
  });

  it("reports DUPLICATE_ENTITY_ID for duplicate act ids", () => {
    const document = createMinimalStoryDocument({ storyId: "story_act_dup" });
    const duplicateId = document.acts[0]!.id;
    document.acts = [
      document.acts[0]!,
      { ...document.acts[0]!, id: duplicateId, order: 2, title: "Act 2" },
    ];
    const issues = validateActEntityIds(document);
    expect(issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "DUPLICATE_ENTITY_ID" }),
      ]),
    );
  });
});