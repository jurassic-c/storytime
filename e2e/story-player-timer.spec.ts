import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import { continueFromEntryNarration } from "./helpers/story-player-reference-fixture";
import { seedReferenceCrossSceneStory } from "./helpers/seed-story";

test.describe("story player timer", () => {
  test("counts down then lands on choice beat with option buttons", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1280, height: 720 });

    await registerFreshAuthor(page);
    const storyId = await seedReferenceCrossSceneStory(page, { durationMs: 800 });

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
    await continueFromEntryNarration(dialog);

    await expect(dialog.getByLabel("Current position")).toContainText(/countdown/i);
    await expect(
      dialog.locator('[aria-live="polite"]').filter({ hasText: /remaining/i }),
    ).toContainText(/\d+:\d{2}/, { timeout: 2_000 });

    await expect(dialog.getByRole("button", { name: /^continue$/i })).toHaveCount(0);
    await expect(dialog.getByText(/choice beat/i)).toBeVisible({ timeout: 15_000 });
    await expect(dialog.getByRole("button", { name: /^A$/ })).toBeVisible();
  });
});