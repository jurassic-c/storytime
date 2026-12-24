import {
  isLiveSetMigrationPendingPersist,
  migrateLiveSetBeatsOnLoad,
  parseStoryDocumentWithoutMigration,
  type StoryDocument,
} from "@storytime/schema";

/**
 * Shared read path for every StoryRepository adapter: lazily migrates the stored
 * document using a stable timestamp (the row's `updatedAt`) so repeated reads match,
 * and reports whether the stored bytes still await a persisted convert.
 */
export function readStoredStoryDocument(
  raw: unknown,
  storedAt: Date,
): { document: StoryDocument; liveSetMigrationPending: boolean } {
  const stored = parseStoryDocumentWithoutMigration(raw);
  return {
    document: migrateLiveSetBeatsOnLoad(stored, storedAt.toISOString()),
    liveSetMigrationPending: isLiveSetMigrationPendingPersist(stored),
  };
}
