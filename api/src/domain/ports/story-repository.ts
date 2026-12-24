import type { StoryDocument } from "@storytime/schema";

export type StoryRecord = {
  id: string;
  ownerAccountId: string;
  title: string;
  version: string;
  /** Lazily migrated on read (identical in every adapter). */
  document: StoryDocument;
  /** True when the stored document predates its Live Set convert and has not been re-saved. */
  liveSetMigrationPending?: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type CreateStoryRecord = {
  id: string;
  ownerAccountId: string;
  title: string;
  version: string;
  document: StoryDocument;
  createdAt: Date;
  updatedAt: Date;
};

export type UpdateStoryRecord = {
  id: string;
  title: string;
  document: StoryDocument;
  updatedAt: Date;
};

export interface StoryRepository {
  create(record: CreateStoryRecord): Promise<StoryRecord>;
  findById(id: string): Promise<StoryRecord | null>;
  /** All stories for one-off maintenance scripts (e.g. dev conversion). */
  listAll(): Promise<StoryRecord[]>;
  listOwnedByAccount(ownerAccountId: string): Promise<StoryRecord[]>;
  update(record: UpdateStoryRecord): Promise<StoryRecord>;
}