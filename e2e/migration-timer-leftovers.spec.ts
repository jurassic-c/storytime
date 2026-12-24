import { expect, test, type Page } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import {
  createReferenceCrossSceneTimerWaitDocument,
  createStoryViaApi,
  openStoryWorkspace,
  putStoryDocument,
} from "./helpers/seed-story";

type StoryEnvelope = {
  properties: {
    title: string;
    document: {
      beats: unknown[];
      authoringMeta?: {
        liveSetBeatsMigration?: {
          status?: string;
          leftovers?: Array<{ code: string; message: string; beatId?: string }>;
        };
      };
    };
  };
  actions: Array<{ name: string }>;
};

function waitForStoryGet(page: Page, storyId: string) {
  return page.waitForResponse(
    (response) =>
      response.url().includes(`/api/stories/${storyId}`) &&
      !response.url().includes("/validation") &&
      response.request().method() === "GET" &&
      response.ok(),
  );
}

async function expectBannerAtViewport(
  page: Page,
  width: number,
  height: number,
  messagePattern: RegExp,
) {
  await page.setViewportSize({ width, height });
  await expect(page.getByTestId("live-set-migration-banner")).toBeVisible();
  await expect(page.getByTestId("live-set-conversion-summary")).toContainText(messagePattern);
}

test.describe("Live Set migration timer leftovers", () => {
  test("MIGRATION_TIMER_WAIT_GRAPH blocks Play and lists the named leftover", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await registerFreshAuthor(page);
    const { storyId, title } = await createStoryViaApi(page);
    const legacy = createReferenceCrossSceneTimerWaitDocument(storyId);
    const legacyEntry = legacy.beats[0]!;

    await putStoryDocument(page, storyId, title, legacy, { allowLegacyPacing: true });

    const storyGet = waitForStoryGet(page, storyId);
    await openStoryWorkspace(page, storyId);
    const envelope = (await (await storyGet).json()) as StoryEnvelope;
    const migration = envelope.properties.document.authoringMeta?.liveSetBeatsMigration;

    expect(migration?.status).toBe("needs_author");
    expect(migration?.leftovers?.map((item) => item.code)).toEqual([
      "MIGRATION_TIMER_WAIT_GRAPH",
    ]);
    const entryAfter = envelope.properties.document.beats.find(
      (beat) => (beat as { id?: string }).id === legacyEntry.id,
    ) as {
      body?: { attachments?: unknown[]; text?: string };
      reactions?: Array<{ on?: string; do?: Array<{ op?: string }> }>;
    };
    expect(entryAfter?.body?.attachments?.length).toBeGreaterThan(0);
    expect(entryAfter?.body?.text).toBe(legacyEntry.body.text);
    expect(
      entryAfter?.reactions?.some(
        (reaction) =>
          reaction.on === "timer.completed" &&
          reaction.do?.some((action) => action.op === "followEdge"),
      ),
    ).toBe(true);
    expect(
      envelope.properties.document.beats.some(
        (beat) => (beat as { kind?: string }).kind === "timer",
      ),
    ).toBe(false);
    expect(envelope.actions.map((action) => action.name)).not.toContain("play");

    await expect(page.getByRole("button", { name: /play story/i })).toBeDisabled();
    await expect(page.getByTestId("live-set-conversion-summary")).toContainText(
      /timer-wait pacing/i,
    );
    await expect(
      page.getByRole("link", { name: /open beat/i }).first(),
    ).toBeVisible();

    await expectBannerAtViewport(page, 375, 812, /timer-wait pacing/i);
    await expectBannerAtViewport(page, 1280, 720, /timer-wait pacing/i);
  });

  test("MIGRATION_TIMER_ATTACHMENT_UNPROVEN blocks Play for attachment-only legacy PUT", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await registerFreshAuthor(page);
    const { storyId, title, document } = await createStoryViaApi(page);
    const legacy = structuredClone(document) as {
      authoringMeta?: unknown;
      entry: { beatId: string };
      beats: Array<{
        id: string;
        kind?: string;
        body?: { text?: string; attachments?: unknown[] };
        reactions?: unknown[];
      }>;
    };
    delete legacy.authoringMeta;
    const entry = legacy.beats.find((beat) => beat.id === legacy.entry.beatId)!;
    entry.body = {
      text: (entry.body?.text as string | undefined) ?? "Attachment only",
      attachments: [{ id: "att_only", kind: "timer", durationMs: 3000 }],
    };
    entry.reactions = [];

    await putStoryDocument(page, storyId, title, legacy, { allowLegacyPacing: true });

    const storyGet = waitForStoryGet(page, storyId);
    await openStoryWorkspace(page, storyId);
    const envelope = (await (await storyGet).json()) as StoryEnvelope;
    const migration = envelope.properties.document.authoringMeta?.liveSetBeatsMigration;

    expect(migration?.status).toBe("needs_author");
    expect(migration?.leftovers?.map((item) => item.code)).toEqual([
      "MIGRATION_TIMER_ATTACHMENT_UNPROVEN",
    ]);
    const entryAfter = envelope.properties.document.beats.find(
      (beat) => (beat as { id?: string }).id === entry.id,
    ) as { body?: { attachments?: Array<{ id?: string }> }; reactions?: unknown[] };
    expect(entryAfter?.body?.attachments).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: "att_only", kind: "timer" })]),
    );
    expect(entryAfter?.reactions).toEqual([]);
    expect(envelope.actions.map((action) => action.name)).not.toContain("play");
    await expect(page.getByRole("button", { name: /play story/i })).toBeDisabled();
    await expect(page.getByTestId("live-set-conversion-summary")).toContainText(
      /timer attachment/i,
    );
  });
});