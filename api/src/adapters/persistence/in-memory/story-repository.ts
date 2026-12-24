import type {
  CreateStoryRecord,
  StoryRecord,
  StoryRepository,
  UpdateStoryRecord,
} from "../../../domain/ports/story-repository.js";
import { readStoredStoryDocument } from "../../../domain/story/read-stored-story-document.js";

function toStoryRecord(stored: StoryRecord): StoryRecord {
  const { document, liveSetMigrationPending } = readStoredStoryDocument(
    stored.document,
    stored.updatedAt,
  );
  return { ...stored, document, liveSetMigrationPending };
}

/** Stores documents as written; reads migrate exactly like the Drizzle adapter. */
export class InMemoryStoryRepository implements StoryRepository {
  private readonly stories = new Map<string, StoryRecord>();

  /** Test helper for synchronous seeding without awaiting create(). */
  createSync(record: CreateStoryRecord): StoryRecord {
    const stored: StoryRecord = { ...record };
    this.stories.set(record.id, stored);
    return toStoryRecord(stored);
  }

  async create(record: CreateStoryRecord): Promise<StoryRecord> {
    return this.createSync(record);
  }

  async findById(id: string): Promise<StoryRecord | null> {
    const stored = this.stories.get(id);
    return stored ? toStoryRecord(stored) : null;
  }

  async listAll(): Promise<StoryRecord[]> {
    return [...this.stories.values()].map(toStoryRecord);
  }

  async listOwnedByAccount(ownerAccountId: string): Promise<StoryRecord[]> {
    return [...this.stories.values()]
      .filter((story) => story.ownerAccountId === ownerAccountId)
      .map(toStoryRecord);
  }

  async update(record: UpdateStoryRecord): Promise<StoryRecord> {
    const existing = this.stories.get(record.id);
    if (!existing) {
      throw new Error(`Story not found: ${record.id}`);
    }
    const updated: StoryRecord = {
      ...existing,
      title: record.title,
      document: record.document,
      updatedAt: record.updatedAt,
      version: record.document.version,
    };
    this.stories.set(record.id, updated);
    return toStoryRecord(updated);
  }
}