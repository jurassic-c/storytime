import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import {
  buildReferenceCrossSceneStory,
  continueFromEntryNarration,
} from "./helpers/story-player-reference-fixture";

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

test.describe("story player reference flow", () => {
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

  test("choice A advances to Scene 2 entry", async ({ page }) => {
    const storyId = await buildReferenceCrossSceneStory(page);
    const dialog = await openPlayModal(page, storyId);

    await continueFromEntryNarration(dialog);

    await expect(dialog.getByText(/choice beat/i)).toBeVisible({ timeout: 15_000 });
    await expect(dialog.getByRole("button", { name: /^A$/ })).toBeVisible();
    await expect(dialog.getByRole("button", { name: /^B$/ })).toBeVisible();

    await dialog.getByRole("button", { name: /^A$/ }).click();
    const position = dialog.getByLabel("Current position");
    await expect(position).toContainText(/scene 2/i, { timeout: 10_000 });
    await expect(position).toContainText(/scene 2 entry/i);
  });

  test("choice B advances to Scene 3 entry", async ({ page }) => {
    const storyId = await buildReferenceCrossSceneStory(page);
    const dialog = await openPlayModal(page, storyId);

    await continueFromEntryNarration(dialog);
    await expect(dialog.getByText(/choice beat/i)).toBeVisible({ timeout: 15_000 });
    await dialog.getByRole("button", { name: /^B$/ }).click();
    const position = dialog.getByLabel("Current position");
    await expect(position).toContainText(/scene 3/i, { timeout: 10_000 });
    await expect(position).toContainText(/scene 3 entry/i);
  });
});