import { parseStoryDocument } from "@storytime/schema";
import { eq, inArray } from "drizzle-orm";

import { pruneOrphanNarrationPaths } from "../../../../domain/story/orphan-narration-paths.js";
import type { DrizzleExecutor } from "../client.js";
import { dataMigrations, stories } from "../schema.js";
import type { MigrationScope } from "./migration-scope.js";

export const PRUNE_ORPHAN_NARRATION_PATHS_MIGRATION_ID =
  "2026_12_09_prune_orphan_narration_paths";

export type PruneOrphanNarrationPathsMigrationResult = {
  storiesUpdated: number;
  edgesRemoved: number;
  applied: boolean;
};

export async function applyPruneOrphanNarrationPathsMigration(
  db: DrizzleExecutor,
  options: MigrationScope = {},
): Promise<PruneOrphanNarrationPathsMigrationResult> {
  return db.transaction(async (tx) => {
    const existing = await tx
      .select({ id: dataMigrations.id })
      .from(dataMigrations)
      .where(eq(dataMigrations.id, PRUNE_ORPHAN_NARRATION_PATHS_MIGRATION_ID))
      .limit(1);
    if (existing.length > 0) {
      return { storiesUpdated: 0, edgesRemoved: 0, applied: false };
    }

    const rowsQuery = tx
      .select({ id: stories.id, document: stories.document })
      .from(stories);
    // Production runs unscoped; tests pass storyIds so cost does not depend on shared-DB size.
    const rows =
      options.storyIds === undefined
        ? await rowsQuery
        : options.storyIds.length === 0
          ? []
          : await rowsQuery.where(inArray(stories.id, [...options.storyIds]));
    let storiesUpdated = 0;
    let edgesRemoved = 0;

    for (const row of rows) {
      let document;
      try {
        document = parseStoryDocument(row.document);
      } catch (cause) {
        throw new Error(`Failed to parse story document for story ${row.id}`, {
          cause,
        });
      }
      const pruned = pruneOrphanNarrationPaths(document);
      if (!pruned.changed) {
        continue;
      }
      storiesUpdated += 1;
      edgesRemoved += pruned.removedEdgeIds.length;
      await tx
        .update(stories)
        .set({
          document: pruned.document,
          semver: pruned.document.version,
          updatedAt: new Date(),
        })
        .where(eq(stories.id, row.id));
    }

    // A scoped run only covered some stories, so it must not mark the migration done globally.
    if (options.storyIds === undefined) {
      await tx.insert(dataMigrations).values({
        id: PRUNE_ORPHAN_NARRATION_PATHS_MIGRATION_ID,
      });
    }

    return { storiesUpdated, edgesRemoved, applied: true };
  });
}