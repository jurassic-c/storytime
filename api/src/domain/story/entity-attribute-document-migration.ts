import {
  normalizeStoryDocumentForPersist,
  parseStoryDocument,
  type StoryDocument,
} from "@storytime/schema";

export type EntityAttributeDocumentMigrationResult = {
  document: StoryDocument;
  changed: boolean;
};

function canonicalPersistedDocument(raw: unknown): StoryDocument {
  return normalizeStoryDocumentForPersist(
    parseStoryDocument(raw) as unknown as Record<string, unknown>,
  ) as StoryDocument;
}

export function migrateStoryDocumentEntityAttributes(
  raw: unknown,
): EntityAttributeDocumentMigrationResult {
  const normalized = canonicalPersistedDocument(raw);
  const changed = JSON.stringify(normalized) !== JSON.stringify(raw);
  return { document: normalized, changed };
}