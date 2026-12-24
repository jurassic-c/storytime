import type { DrizzleDb } from "./client.js";
import {
  ENTITY_ATTRIBUTE_TITLE_TO_NAME_MIGRATION_ID,
  applyEntityAttributeTitleToNameMigration,
} from "./data-migrations/entity-attribute-title-to-name.js";
import {
  PRUNE_ORPHAN_NARRATION_PATHS_MIGRATION_ID,
  applyPruneOrphanNarrationPathsMigration,
} from "./data-migrations/prune-orphan-narration-paths.js";

export async function runDataMigrations(db: DrizzleDb): Promise<void> {
  const pruneResult = await applyPruneOrphanNarrationPathsMigration(db);
  if (pruneResult.applied) {
    console.log(
      `Applied data migration ${PRUNE_ORPHAN_NARRATION_PATHS_MIGRATION_ID}: ` +
        `${pruneResult.storiesUpdated} stories updated, ${pruneResult.edgesRemoved} edges removed.`,
    );
  }

  const entityAttrResult = await applyEntityAttributeTitleToNameMigration(db);
  if (entityAttrResult.applied) {
    console.log(
      `Applied data migration ${ENTITY_ATTRIBUTE_TITLE_TO_NAME_MIGRATION_ID}: ` +
        `${entityAttrResult.storiesUpdated} stories updated.`,
    );
  }
}