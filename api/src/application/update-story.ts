import {
  bumpStoryVersionMinor,
  migrateLiveSetBeatsOnLoad,
  normalizeStoryDocumentForPersist,
  parseStoryDocumentWithoutMigration,
  shouldBumpStoryVersionAfterMigration,
  type StoryDocument,
} from "@storytime/schema";

import type { StoryRecord, StoryRepository } from "../domain/ports/story-repository.js";
import type { Clock } from "../domain/ports/clock.js";
import {
  StoryForbiddenError,
  StoryNotFoundError,
} from "./get-story.js";

export class InvalidStoryDocumentError extends Error {
  constructor(message = "invalid story document") {
    super(message);
    this.name = "InvalidStoryDocumentError";
  }
}

export type UpdateStoryInput = {
  storyId: string;
  ownerAccountId: string;
  title?: string | null;
  document: unknown;
};

export type UpdateStoryDeps = {
  storyRepository: StoryRepository;
  clock: Clock;
};

function resolveTitle(
  inputTitle: string | null | undefined,
  documentTitle: string,
  existingTitle: string,
): string {
  if (inputTitle != null && inputTitle.trim().length > 0) {
    return inputTitle.trim();
  }
  if (documentTitle.trim().length > 0) {
    return documentTitle.trim();
  }
  return existingTitle;
}

export function createUpdateStory(deps: UpdateStoryDeps) {
  return async function updateStory(input: UpdateStoryInput): Promise<StoryRecord> {
    const existing = await deps.storyRepository.findById(input.storyId);
    if (!existing) {
      throw new StoryNotFoundError();
    }
    if (existing.ownerAccountId !== input.ownerAccountId) {
      throw new StoryForbiddenError();
    }

    let preMigrate: StoryDocument;
    try {
      preMigrate = parseStoryDocumentWithoutMigration(input.document);
    } catch {
      throw new InvalidStoryDocumentError();
    }
    if (preMigrate.id !== input.storyId) {
      throw new InvalidStoryDocumentError("document id mismatch");
    }

    const parsedDocument = migrateLiveSetBeatsOnLoad(
      preMigrate,
      deps.clock.now().toISOString(),
    );
    const title = resolveTitle(input.title, parsedDocument.title, existing.title);
    const bumpVersion =
      parsedDocument.authoringMeta?.liveSetBeatsMigration?.status === "complete" &&
      (existing.liveSetMigrationPending === true ||
        shouldBumpStoryVersionAfterMigration(preMigrate, parsedDocument));
    const version = bumpVersion
      ? bumpStoryVersionMinor(parsedDocument.version)
      : parsedDocument.version;
    const document: StoryDocument = normalizeStoryDocumentForPersist({
      ...parsedDocument,
      title,
      version,
    }) as StoryDocument;
    const now = deps.clock.now();

    return deps.storyRepository.update({
      id: input.storyId,
      title,
      document,
      updatedAt: now,
    });
  };
}

export type UpdateStory = ReturnType<typeof createUpdateStory>;