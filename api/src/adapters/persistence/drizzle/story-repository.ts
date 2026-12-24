import type { StoryDocument } from "@storytime/schema";
import { desc, eq } from "drizzle-orm";

import type {
  CreateStoryRecord,
  StoryRecord,
  StoryRepository,
  UpdateStoryRecord,
} from "../../../domain/ports/story-repository.js";
import { readStoredStoryDocument } from "../../../domain/story/read-stored-story-document.js";
import type { DrizzleDb } from "./client.js";
import { stories } from "./schema.js";

function toStoryRecord(row: typeof stories.$inferSelect): StoryRecord {
  const { document, liveSetMigrationPending } = readStoredStoryDocument(
    row.document,
    row.updatedAt,
  );
  return {
    id: row.id,
    ownerAccountId: row.ownerAccountId,
    title: row.title,
    version: row.semver,
    document,
    liveSetMigrationPending,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class DrizzleStoryRepository implements StoryRepository {
  constructor(private readonly db: DrizzleDb) {}

  async create(record: CreateStoryRecord): Promise<StoryRecord> {
    const [row] = await this.db
      .insert(stories)
      .values({
        id: record.id,
        ownerAccountId: record.ownerAccountId,
        title: record.title,
        semver: record.version,
        document: record.document as StoryDocument,
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
      })
      .returning();
    if (!row) {
      throw new Error("Failed to insert story");
    }
    return toStoryRecord(row);
  }

  async findById(id: string): Promise<StoryRecord | null> {
    const [row] = await this.db
      .select()
      .from(stories)
      .where(eq(stories.id, id))
      .limit(1);
    return row ? toStoryRecord(row) : null;
  }

  async listAll(): Promise<StoryRecord[]> {
    const rows = await this.db.select().from(stories).orderBy(desc(stories.updatedAt));
    return rows.map(toStoryRecord);
  }

  async listOwnedByAccount(ownerAccountId: string): Promise<StoryRecord[]> {
    const rows = await this.db
      .select()
      .from(stories)
      .where(eq(stories.ownerAccountId, ownerAccountId))
      .orderBy(desc(stories.updatedAt));
    return rows.map(toStoryRecord);
  }

  async update(record: UpdateStoryRecord): Promise<StoryRecord> {
    const [row] = await this.db
      .update(stories)
      .set({
        title: record.title,
        semver: record.document.version,
        document: record.document as StoryDocument,
        updatedAt: record.updatedAt,
      })
      .where(eq(stories.id, record.id))
      .returning();
    if (!row) {
      throw new Error(`Story not found: ${record.id}`);
    }
    return toStoryRecord(row);
  }
}