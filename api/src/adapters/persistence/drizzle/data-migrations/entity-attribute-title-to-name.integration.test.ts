import { randomUUID } from "node:crypto";

import { storyDocumentSchema } from "@storytime/schema";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createMinimalStoryDocument } from "../../../../domain/story/minimal-story-graph-factory.js";
import { createDrizzleClient } from "../client.js";
import {
  ENTITY_ATTRIBUTE_TITLE_TO_NAME_MIGRATION_ID,
  applyEntityAttributeTitleToNameMigration,
} from "./entity-attribute-title-to-name.js";
import { accounts, dataMigrations, stories } from "../schema.js";

const databaseUrl = process.env.DATABASE_URL;
const describeIntegration = databaseUrl ? describe : describe.skip;

class IntegrationTestRollback extends Error {
  constructor() {
    super("integration test transaction rollback");
    this.name = "IntegrationTestRollback";
  }
}

// Hits Postgres and applies a data migration; slower than in-memory unit tests by design.
describeIntegration("entity attribute title to name data migration", () => {
  const ownerAccountId = randomUUID();
  const db = createDrizzleClient(databaseUrl!);
  const createdStoryIds: string[] = [];

  beforeAll(async () => {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "data_migrations" (
        "id" text PRIMARY KEY NOT NULL,
        "applied_at" timestamp with time zone DEFAULT now() NOT NULL
      )
    `);
    await db.insert(accounts).values({
      id: ownerAccountId,
      issuer: "https://integration.test",
      subject: `owner-${ownerAccountId}`,
      email: `entity-attr-mig-${ownerAccountId}@integration.test`,
      displayName: "Entity Attr Migration Owner",
      createdAt: new Date("2026-12-11T12:00:00.000Z"),
    });

  });

  afterAll(async () => {
    for (const id of createdStoryIds) {
      await db.delete(stories).where(eq(stories.id, id));
    }
    await db.delete(accounts).where(eq(accounts.id, ownerAccountId));
  });

  function legacyTitleOnlyDocument(storyId: string) {
    const base = createMinimalStoryDocument({ storyId });
    const sceneId = base.scenes[0]!.id;
    const beatId = base.entry.beatId;
    return {
      ...base,
      scenes: [
        {
          id: sceneId,
          title: "Legacy Harbor",
          entryBeatId: beatId,
        },
      ],
      beats: base.beats,
    };
  }

  it(
    "rewrites stored documents and records migration once (rolled back)",
    async () => {
    const storyId = randomUUID();
    const document = legacyTitleOnlyDocument(storyId);
    const now = new Date("2026-12-11T13:00:00.000Z");

    try {
      await db.transaction(async (tx) => {
        await tx
          .delete(dataMigrations)
          .where(eq(dataMigrations.id, ENTITY_ATTRIBUTE_TITLE_TO_NAME_MIGRATION_ID));

        await tx.insert(stories).values({
          id: storyId,
          ownerAccountId,
          title: document.title,
          semver: document.version,
          document,
          createdAt: now,
          updatedAt: now,
        });

        const first = await applyEntityAttributeTitleToNameMigration(tx, {
          storyIds: [storyId],
        });
        expect(first.applied).toBe(true);
        expect(first.storiesUpdated).toBe(1);

        const [row] = await tx
          .select()
          .from(stories)
          .where(eq(stories.id, storyId))
          .limit(1);
        const loaded = storyDocumentSchema.parse(row!.document);
        expect(loaded.scenes[0]?.name).toBe("Legacy Harbor");
        expect(loaded.scenes[0]).not.toHaveProperty("title");

        // Scoped runs must not write the global journal row.
        const journal = await tx
          .select({ id: dataMigrations.id })
          .from(dataMigrations)
          .where(eq(dataMigrations.id, ENTITY_ATTRIBUTE_TITLE_TO_NAME_MIGRATION_ID));
        expect(journal).toHaveLength(0);

        throw new IntegrationTestRollback();
      });
    } catch (error) {
      if (!(error instanceof IntegrationTestRollback)) {
        throw error;
      }
    }
    },
    15_000,
  );

  it("does not re-run when the migration journal row already exists (rolled back)", async () => {
    const storyId = randomUUID();
    const document = legacyTitleOnlyDocument(storyId);
    const now = new Date("2026-12-11T14:00:00.000Z");

    try {
      await db.transaction(async (tx) => {
        await tx
          .insert(dataMigrations)
          .values({ id: ENTITY_ATTRIBUTE_TITLE_TO_NAME_MIGRATION_ID })
          .onConflictDoNothing();
        await tx.insert(stories).values({
          id: storyId,
          ownerAccountId,
          title: document.title,
          semver: document.version,
          document,
          createdAt: now,
          updatedAt: now,
        });

        const result = await applyEntityAttributeTitleToNameMigration(tx, { storyIds: [storyId] });
        expect(result.applied).toBe(false);
        expect(result.storiesUpdated).toBe(0);

        const [row] = await tx.select().from(stories).where(eq(stories.id, storyId)).limit(1);
        expect(row!.document).toEqual(JSON.parse(JSON.stringify(document)));

        throw new IntegrationTestRollback();
      });
    } catch (error) {
      if (!(error instanceof IntegrationTestRollback)) {
        throw error;
      }
    }
  });
});