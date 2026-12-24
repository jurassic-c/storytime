import { randomUUID } from "node:crypto";

import { storyDocumentSchema } from "@storytime/schema";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createUpdateStory } from "../../../application/update-story.js";
import { createMinimalStoryDocument } from "../../../domain/story/minimal-story-graph-factory.js";
import { createDrizzleClient } from "./client.js";
import { accounts, stories } from "./schema.js";
import { DrizzleStoryRepository } from "./story-repository.js";

const databaseUrl = process.env.DATABASE_URL;
const describeIntegration = databaseUrl ? describe : describe.skip;

// Hits Postgres for repository contract coverage; slower than in-memory unit tests by design.
describeIntegration("DrizzleStoryRepository (Postgres contract)", () => {
  const ownerAccountId = randomUUID();
  const otherAccountId = randomUUID();
  const repo = new DrizzleStoryRepository(createDrizzleClient(databaseUrl!));
  const db = createDrizzleClient(databaseUrl!);
  const createdStoryIds: string[] = [];

  beforeAll(async () => {
    const now = new Date("2026-12-08T12:00:00.000Z");
    await db.insert(accounts).values([
      {
        id: ownerAccountId,
        issuer: "https://integration.test",
        subject: `owner-${ownerAccountId}`,
        email: `owner-${ownerAccountId}@integration.test`,
        displayName: "Integration Owner",
        createdAt: now,
      },
      {
        id: otherAccountId,
        issuer: "https://integration.test",
        subject: `other-${otherAccountId}`,
        email: `other-${otherAccountId}@integration.test`,
        displayName: "Other Author",
        createdAt: now,
      },
    ]);
  });

  afterAll(async () => {
    if (createdStoryIds.length > 0) {
      for (const id of createdStoryIds) {
        await db.delete(stories).where(eq(stories.id, id));
      }
    }
    await db.delete(accounts).where(eq(accounts.id, ownerAccountId));
    await db.delete(accounts).where(eq(accounts.id, otherAccountId));
  });

  it("create persists a minimal owned story row", async () => {
    const storyId = randomUUID();
    createdStoryIds.push(storyId);
    const createdAt = new Date("2026-12-08T13:00:00.000Z");
    const document = createMinimalStoryDocument({ storyId });

    const created = await repo.create({
      id: storyId,
      ownerAccountId,
      title: document.title,
      version: document.version,
      document,
      createdAt,
      updatedAt: createdAt,
    });

    expect(created.id).toBe(storyId);
    expect(created.ownerAccountId).toBe(ownerAccountId);
    expect(created.document.entry.beatId).toBe(document.entry.beatId);

    const loaded = await repo.findById(storyId);
    expect(loaded?.title).toBe("Untitled story");
    expect(loaded?.document.edges.beat).toEqual([]);
  });

  it("listOwnedByAccount returns only that owner ordered by updatedAt desc", async () => {
    const olderId = randomUUID();
    const newerId = randomUUID();
    createdStoryIds.push(olderId, newerId);
    const olderAt = new Date("2026-12-08T14:00:00.000Z");
    const newerAt = new Date("2026-12-08T15:00:00.000Z");
    const olderDoc = createMinimalStoryDocument({
      storyId: olderId,
      title: "Older",
    });
    const newerDoc = createMinimalStoryDocument({
      storyId: newerId,
      title: "Newer",
    });

    await repo.create({
      id: olderId,
      ownerAccountId,
      title: olderDoc.title,
      version: olderDoc.version,
      document: olderDoc,
      createdAt: olderAt,
      updatedAt: olderAt,
    });
    await repo.create({
      id: newerId,
      ownerAccountId,
      title: newerDoc.title,
      version: newerDoc.version,
      document: newerDoc,
      createdAt: newerAt,
      updatedAt: newerAt,
    });
    const foreignStoryId = randomUUID();
    createdStoryIds.push(foreignStoryId);
    await repo.create({
      id: foreignStoryId,
      ownerAccountId: otherAccountId,
      title: "Foreign",
      version: "1.0.0",
      document: createMinimalStoryDocument({ storyId: foreignStoryId }),
      createdAt: newerAt,
      updatedAt: newerAt,
    });

    const owned = await repo.listOwnedByAccount(ownerAccountId);
    const ownedIds = owned.map((story) => story.id);
    expect(ownedIds).toContain(olderId);
    expect(ownedIds).toContain(newerId);
    expect(ownedIds.indexOf(newerId)).toBeLessThan(ownedIds.indexOf(olderId));
    expect(owned.every((story) => story.ownerAccountId === ownerAccountId)).toBe(
      true,
    );
  });

  it("listAll returns every story ordered by updatedAt desc", async () => {
    // listAll is a full-table scan; run it against a transaction-local temp `stories` table
    // (shadows public via search_path) so cost and results do not depend on the shared dev DB.
    const olderId = randomUUID();
    const newerId = randomUUID();
    const foreignId = randomUUID();
    const olderAt = new Date("2026-12-08T14:00:00.000Z");
    const newerAt = new Date("2026-12-08T15:00:00.000Z");
    const seed = (id: string, owner: string, title: string, at: Date) => {
      const document = createMinimalStoryDocument({ storyId: id, title });
      return {
        id,
        ownerAccountId: owner,
        title,
        version: document.version,
        document,
        createdAt: at,
        updatedAt: at,
      };
    };

    class Rollback extends Error {}
    try {
      await db.transaction(async (tx) => {
        await tx.execute(
          sql`CREATE TEMP TABLE stories (LIKE public.stories INCLUDING DEFAULTS) ON COMMIT DROP`,
        );
        const scoped = new DrizzleStoryRepository(tx as unknown as typeof db);
        await scoped.create(seed(olderId, ownerAccountId, "Older", olderAt));
        await scoped.create(seed(newerId, ownerAccountId, "Newer", newerAt));
        await scoped.create(seed(foreignId, otherAccountId, "Foreign", newerAt));

        const all = await scoped.listAll();
        const ids = all.map((story) => story.id);
        expect(ids).toHaveLength(3);
        expect(ids).toEqual(expect.arrayContaining([olderId, newerId, foreignId]));
        expect(ids[2]).toBe(olderId);
        expect(ids.indexOf(newerId)).toBeLessThan(ids.indexOf(olderId));
        expect(ids.indexOf(foreignId)).toBeLessThan(ids.indexOf(olderId));
        throw new Rollback();
      });
    } catch (error) {
      if (!(error instanceof Rollback)) {
        throw error;
      }
    }
  });

  it("update round-trips nested JSONB document fields", async () => {
    const storyId = randomUUID();
    createdStoryIds.push(storyId);
    const createdAt = new Date("2026-12-08T16:00:00.000Z");
    const base = createMinimalStoryDocument({ storyId });
    const choiceId = `${storyId}_choice_1`;
    const sceneId = base.entry.sceneId;
    const narrationId = base.entry.beatId;

    const richDocument = storyDocumentSchema.parse({
      ...base,
      title: "Moonlit Crossing",
      beats: [
        ...base.beats,
        {
          id: choiceId,
          sceneId,
          kind: "choice",
          title: "Branch",
          body: {},
        },
      ],
      edges: {
        ...base.edges,
        beat: [
          {
            id: `${storyId}_path_choice`,
            fromBeatId: narrationId,
            toBeatId: choiceId,
            kind: "default",
            label: "default",
          },
        ],
      },
      clientHints: {
        editor: {
          layout: {
            beat: {
              [sceneId]: {
                [narrationId]: { x: 40, y: 120 },
                [choiceId]: { x: 280, y: 120 },
              },
            },
          },
        },
      },
    });

    await repo.create({
      id: storyId,
      ownerAccountId,
      title: base.title,
      version: base.version,
      document: base,
      createdAt,
      updatedAt: createdAt,
    });

    const updatedAt = new Date("2026-12-08T17:00:00.000Z");
    const saved = await repo.update({
      id: storyId,
      title: "Moonlit Crossing",
      document: richDocument,
      updatedAt,
    });

    expect(saved.title).toBe("Moonlit Crossing");
    expect(saved.document.beats.some((beat) => beat.id === choiceId)).toBe(true);
    expect(saved.document.edges.beat).toHaveLength(1);

    const reloaded = await repo.findById(storyId);
    expect(reloaded?.document.title).toBe("Moonlit Crossing");
    const beatLayout = (
      reloaded?.document.clientHints as {
        editor?: {
          layout?: {
            beat?: Record<string, Record<string, { x: number; y: number }>>;
          };
        };
      }
    )?.editor?.layout?.beat?.[sceneId];
    expect(beatLayout?.[choiceId]).toEqual({ x: 280, y: 120 });
  });

  it("reads a legacy document as converted + pending and bumps version on GET→PUT (parity with in-memory)", async () => {
    const storyId = randomUUID();
    createdStoryIds.push(storyId);
    const storedAt = new Date("2026-12-08T18:00:00.000Z");
    const legacy = createMinimalStoryDocument({
      storyId,
      stampLiveSetMigration: false,
    });
    delete legacy.authoringMeta;
    legacy.beats[0]!.reactions = [
      { on: "beat.entered", do: [{ op: "revealContinue" }] },
    ];
    await db.insert(stories).values({
      id: storyId,
      ownerAccountId,
      title: legacy.title,
      semver: legacy.version,
      document: legacy,
      createdAt: storedAt,
      updatedAt: storedAt,
    });

    const first = await repo.findById(storyId);
    const second = await repo.findById(storyId);
    expect(first?.liveSetMigrationPending).toBe(true);
    expect(first?.document.authoringMeta?.liveSetBeatsMigration?.status).toBe("complete");
    expect(first?.document.authoringMeta?.liveSetBeatsMigration?.convertedAt).toBe(
      storedAt.toISOString(),
    );
    expect(second?.document).toEqual(first?.document);

    const updateStory = createUpdateStory({
      storyRepository: repo,
      clock: { now: () => new Date("2026-12-08T19:00:00.000Z") },
    });
    const saved = await updateStory({
      storyId,
      ownerAccountId,
      document: first!.document,
    });
    expect(saved.document.version).toBe("1.1.0");
    expect(saved.liveSetMigrationPending).toBe(false);
  });
});