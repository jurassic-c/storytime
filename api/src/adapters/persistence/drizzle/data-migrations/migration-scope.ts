export type MigrationScope = {
  /**
   * Limit the row scan to these stories (integration tests). A scoped run does NOT record
   * the global "migration applied" journal row; omit to migrate every story and record it.
   */
  storyIds?: readonly string[];
};
