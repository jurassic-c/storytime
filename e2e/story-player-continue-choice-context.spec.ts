import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import {
  createChoicePromptDocument,
  createContinueHubDocument,
  seedDocumentStory,
} from "./helpers/seed-story";

test.describe("story player continue and choice context", () => {
  test.beforeEach(async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1280, height: 720 });
    await registerFreshAuthor(page);
  });

  test("Continue on a held narration navigates via the path", async ({ page }) => {
    const storyId = await seedDocumentStory(page, createContinueHubDocument);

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
    await expect(dialog.getByText(/pause here before the hub/i)).toBeVisible();
    await dialog.getByRole("button", { name: /^continue$/i }).click();
    await expect(dialog.getByText(/you arrived at the hub/i)).toBeVisible();
    await expect(dialog.getByLabel("Current position")).toContainText(/hub beat/i);
  });

  test("choice prompt appears above options in Story Player", async ({ page }) => {
    const storyId = await seedDocumentStory(page, createChoicePromptDocument);

    const storyGet = await page.request.get(`/api/stories/${storyId}`);
    expect(storyGet.ok()).toBe(true);
    const storyBody = await storyGet.json();
    expect(
      storyBody.properties.document.authoringMeta.liveSetBeatsMigration.status,
    ).toBe("complete");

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
    await expect(dialog.getByText(/which way will you go/i)).toBeVisible();
    await expect(dialog.getByText(/no narration text/i)).toHaveCount(0);
    await expect(dialog.getByRole("button", { name: /^forward$/i })).toBeVisible();
  });
});