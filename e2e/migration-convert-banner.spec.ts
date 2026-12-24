import { expect, test, type Page } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import {
  createStoryViaApi,
  openStoryWorkspace,
  putStoryDocument,
  satisfySetPlayReadyDocument,
} from "./helpers/seed-story";

type StoryEnvelope = {
  properties: {
    title: string;
    document: {
      beats: Array<{ id: string; kind: string; body?: { text?: string } }>;
      authoringMeta?: { liveSetBeatsMigration?: { status?: string } };
    };
  };
  links: unknown;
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

test.describe("Live Set migration banner", () => {
  test("shows a summary after auto-converting follow-free move reactions", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await registerFreshAuthor(page);
    const { storyId, title, document } = await createStoryViaApi(page);
    const legacy = satisfySetPlayReadyDocument(document) as {
      beats: Array<{
        id: string;
        kind: string;
        title?: string;
        body?: unknown;
        reactions?: unknown[];
      }>;
    };
    const entry = legacy.beats[0]!;
    const entryText = (entry.body as { text: string }).text;
    entry.reactions = [
      {
        on: "beat.entered",
        do: [{ op: "enterSet", characterId: "bob", setId: "play_ready_stage" }],
      },
    ];
    delete (legacy as { authoringMeta?: unknown }).authoringMeta;

    await putStoryDocument(page, storyId, title, legacy);

    const storyGet = waitForStoryGet(page, storyId);
    await openStoryWorkspace(page, storyId);
    const envelope = (await (await storyGet).json()) as StoryEnvelope;
    expect(envelope).toHaveProperty("links");
    expect(envelope.actions.map((action) => action.name)).toContain("play");
    expect(envelope.properties.document.authoringMeta?.liveSetBeatsMigration?.status).toBe(
      "complete",
    );
    const beats = envelope.properties.document.beats;
    expect(beats.some((beat) => beat.kind === "moveCharacter")).toBe(true);
    expect(beats.find((beat) => beat.id === entry.id)?.body?.text).toBe(entryText);

    await expect(page.getByTestId("live-set-migration-banner")).toBeVisible();
    await expect(page.getByTestId("live-set-migration-banner")).toContainText(
      /Story upgraded to Live Set beats/i,
    );
    await expect(page.getByTestId("live-set-conversion-summary")).toContainText(
      /1 Move beats/i,
    );
    await expect(page.getByRole("button", { name: /play story/i })).toBeEnabled();
  });

  test("needs_author leftovers block Play and show attention copy", async ({ page }) => {
    test.setTimeout(120_000);
    await registerFreshAuthor(page);
    const { storyId, title, document } = await createStoryViaApi(page);
    const legacy = satisfySetPlayReadyDocument(document) as {
      beats: Array<{ id: string; reactions?: unknown[] }>;
    };
    legacy.beats[0]!.reactions = [
      {
        on: "beat.entered",
        do: [{ op: "followEdge", edgeId: "missing_edge" }],
      },
    ];
    delete (legacy as { authoringMeta?: unknown }).authoringMeta;

    await putStoryDocument(page, storyId, title, legacy);
    const storyGet = waitForStoryGet(page, storyId);
    await openStoryWorkspace(page, storyId);
    const envelope = (await (await storyGet).json()) as StoryEnvelope;
    expect(envelope.actions.map((action) => action.name)).not.toContain("play");
    expect(envelope.properties.document.authoringMeta?.liveSetBeatsMigration?.status).toBe(
      "needs_author",
    );

    // Save works while Play is blocked: PUT the loaded document back, as the editor does.
    const saveResponse = await page.request.put(`/api/stories/${storyId}`, {
      data: { title: "Renamed while blocked", document: envelope.properties.document },
    });
    expect(saveResponse.status()).toBe(200);
    const saved = (await saveResponse.json()) as StoryEnvelope;
    expect(saved.properties.title).toBe("Renamed while blocked");
    expect(saved.properties.document.authoringMeta?.liveSetBeatsMigration?.status).toBe(
      "needs_author",
    );

    await expect(page.getByTestId("live-set-migration-banner")).toContainText(
      /need your attention/i,
    );
    await expect(page.getByRole("button", { name: /play story/i })).toBeDisabled();
  });

  test("pre-upgrade legacy_pacing stories can still be saved without an opt-out", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await registerFreshAuthor(page);
    const { storyId, title, document } = await createStoryViaApi(page);
    const unstamped = { ...document } as { authoringMeta?: unknown };
    delete unstamped.authoringMeta;
    await putStoryDocument(page, storyId, title, unstamped, { allowLegacyPacing: true });

    const storyGet = waitForStoryGet(page, storyId);
    await openStoryWorkspace(page, storyId);
    const envelope = (await (await storyGet).json()) as StoryEnvelope;
    expect(envelope.properties.document.authoringMeta?.liveSetBeatsMigration?.status).toBe(
      "legacy_pacing",
    );

    const saveResponse = await page.request.put(`/api/stories/${storyId}`, {
      data: { title: "Legacy saved", document: envelope.properties.document },
    });
    expect(saveResponse.status()).toBe(200);
    expect(((await saveResponse.json()) as StoryEnvelope).properties.title).toBe("Legacy saved");
  });
});
