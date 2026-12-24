import { describe, expect, it } from "vitest";

import { createMinimalStoryDocument } from "./minimal-story-graph-factory.js";
import { migrateStoryDocumentEntityAttributes } from "./entity-attribute-document-migration.js";

describe("migrateStoryDocumentEntityAttributes", () => {
  it("migrates legacy title-only entities and strips title keys", () => {
    const base = createMinimalStoryDocument({ storyId: "story-mig" });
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

    const result = migrateStoryDocumentEntityAttributes(raw);
    expect(result.changed).toBe(true);
    expect(result.document.scenes[0]?.name).toBe("Harbor Watch");
    expect(result.document.scenes[0]).not.toHaveProperty("title");
  });

  it("is idempotent after a document has been migrated once", () => {
    const legacy = createMinimalStoryDocument({ storyId: "story-mig-idempotent" });
    const first = migrateStoryDocumentEntityAttributes(legacy);
    expect(first.changed).toBe(true);

    const stored = JSON.parse(JSON.stringify(first.document)) as unknown;
    const second = migrateStoryDocumentEntityAttributes(stored);
    expect(second.changed).toBe(false);
    expect(second.document).toEqual(first.document);
  });
});