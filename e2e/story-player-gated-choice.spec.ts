import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import { continueFromEntryNarration } from "./helpers/story-player-reference-fixture";
import { seedReferenceCrossSceneStory } from "./helpers/seed-story";

test.describe("story player gated choice", () => {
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

  test("hides gated option and advances on enabled path", async ({ page }) => {
    const storyId = await seedReferenceCrossSceneStory(page, {
      durationMs: 300,
      gated: true,
    });

    const playButton = page.getByRole("button", { name: /play story/i });
    const playFetch = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await playButton.click();
    await playFetch;

    const dialog = page.getByRole("dialog", { name: /story player/i });
    await continueFromEntryNarration(dialog);
    await expect(dialog.getByText(/choice beat/i)).toBeVisible({ timeout: 15_000 });

    await expect(dialog.getByRole("button", { name: /B/i })).toHaveCount(0);

    await dialog.getByRole("button", { name: /^A$/ }).click();
    const position = dialog.getByLabel("Current position");
    await expect(position).toContainText(/scene 2/i, { timeout: 10_000 });
  });
});