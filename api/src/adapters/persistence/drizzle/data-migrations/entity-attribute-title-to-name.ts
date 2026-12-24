import { eq, inArray } from "drizzle-orm";

import { migrateStoryDocumentEntityAttributes } from "../../../../domain/story/entity-attribute-document-migration.js";
import type { DrizzleExecutor } from "../client.js";
import { dataMigrations, stories } from "../schema.js";
import type { MigrationScope } from "./migration-scope.js";

export const ENTITY_ATTRIBUTE_TITLE_TO_NAME_MIGRATION_ID =
  "2026_12_11_entity_attribute_title_to_name";

export type EntityAttributeTitleToNameMigrationResult = {
  storiesUpdated: number;
  applied: boolean;
};

export async function applyEntityAttributeTitleToNameMigration(
  db: DrizzleExecutor,
  options: MigrationScope = {},
): Promise<EntityAttributeTitleToNameMigrationResult> {
  return db.transaction(async (tx) => {
    const existing = await tx
      .select({ id: dataMigrations.id })
      .from(dataMigrations)
      .where(eq(dataMigrations.id, ENTITY_ATTRIBUTE_TITLE_TO_NAME_MIGRATION_ID))
      .limit(1);
    if (existing.length > 0) {
      return { storiesUpdated: 0, applied: false };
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

    for (const row of rows) {
      let migrated;
      try {
        migrated = migrateStoryDocumentEntityAttributes(row.document);
      } catch (cause) {
        throw new Error(`Failed to normalize story document for story ${row.id}`, {
          cause,
        });
      }
      if (!migrated.changed) {
        continue;
      }
      storiesUpdated += 1;
      await tx
        .update(stories)
        .set({
          document: migrated.document,
          semver: migrated.document.version,
          updatedAt: new Date(),
        })
        .where(eq(stories.id, row.id));
    }

    // A scoped run only covered some stories, so it must not mark the migration done globally.
    if (options.storyIds === undefined) {
      await tx.insert(dataMigrations).values({
        id: ENTITY_ATTRIBUTE_TITLE_TO_NAME_MIGRATION_ID,
      });
    }

    return { storiesUpdated, applied: true };
  });
}