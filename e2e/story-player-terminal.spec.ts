import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import {
  buildReferenceCrossSceneStory,
  continueFromEntryNarration,
} from "./helpers/story-player-reference-fixture";
import {
  createStoryViaApi,
  openStoryWorkspace,
  putStoryDocument,
  satisfySetPlayReadyDocument,
  stripMigrationStamp,
} from "./helpers/seed-story";

async function openPlayModal(
  page: import("@playwright/test").Page,
  storyId: string,
): Promise<import("@playwright/test").Locator> {
  const playButton = page.getByRole("button", { name: /play story/i });
  await expect(playButton).toBeEnabled();

  const playFetch = page.waitForResponse(
    (response) =>
      response.url().includes(`/api/stories/${storyId}`) &&
      response.request().method() === "GET" &&
      response.ok(),
  );
  await playButton.click();
  await playFetch;

  const dialog = page.getByRole("dialog", { name: /story player/i });
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe("story player terminal", () => {
  test.beforeEach(async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1280, height: 720 });

    const initialList = page.waitForResponse(
      (response) =>
        response.url().includes("/api/stories") &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await registerFreshAuthor(page);
    await initialList;
  });

  test("dead-end branch hard-stops with no outgoing path error", async ({ page }) => {
    const storyId = await buildReferenceCrossSceneStory(page);
    const dialog = await openPlayModal(page, storyId);

    await continueFromEntryNarration(dialog);
    await expect(dialog.getByText(/choice beat/i)).toBeVisible({ timeout: 15_000 });
    await dialog.getByRole("button", { name: /^A$/ }).click();

    await expect(dialog.getByText(/you took the alley/i)).toBeVisible({
      timeout: 10_000,
    });
    const position = dialog.getByLabel("Current position");
    await expect(position).toContainText(/scene 2 entry/i);

    await dialog.getByRole("button", { name: /^continue$/i }).click();

    await expect(dialog.getByRole("alert")).toContainText(/scene 2 entry/i);
    await expect(dialog.getByRole("alert")).toContainText(/no outgoing path/i);
    await expect(dialog.getByLabel("Last known position")).toBeVisible();

    await page.setViewportSize({ width: 375, height: 720 });
    await expect(dialog.getByText(/end of playtest path/i)).toHaveCount(0);
    await expect(dialog.getByRole("button", { name: /^play again$/i })).toHaveCount(0);
    await expect(dialog.getByRole("button", { name: /^close$/i })).toHaveCount(1);
  });

  test("legacy_pacing dead-end shows Play again and restart returns to entry", async ({
    page,
  }) => {
    const { storyId, title, document } = await createStoryViaApi(page);
    const stripped = stripMigrationStamp(satisfySetPlayReadyDocument(document));
    await putStoryDocument(page, storyId, title, stripped, { allowLegacyPacing: true });

    const getStory = await page.request.get(`/api/stories/${storyId}`);
    expect(getStory.ok()).toBe(true);
    const body = await getStory.json();
    const status = body.properties?.document?.authoringMeta?.liveSetBeatsMigration?.status;
    expect(status).not.toBe("complete");

    await openStoryWorkspace(page, storyId);
    const dialog = await openPlayModal(page, storyId);

    await expect(dialog.getByText(/end of playtest path/i)).toBeVisible({
      timeout: 10_000,
    });
    await page.setViewportSize({ width: 375, height: 720 });
    await expect(dialog.getByRole("button", { name: /^play again$/i })).toBeVisible();
    await expect(dialog.getByRole("button", { name: /^close$/i })).toHaveCount(1);

    await dialog.getByRole("button", { name: /^play again$/i }).click();

    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/the bridge is watched tonight/i)).toBeVisible();
    const position = dialog.getByLabel("Current position");
    await expect(position).toContainText(/entry beat/i);
    await expect(dialog.getByText(/end of playtest path/i)).toHaveCount(0);
  });
});