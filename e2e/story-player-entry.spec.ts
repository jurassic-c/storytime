import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import { seedOpenStory } from "./helpers/seed-story";

test.describe("story player entry", () => {
  test("opens modal with entry narration, blocks save, Escape closes, Close returns focus", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 1280, height: 720 });

    await registerFreshAuthor(page);
    const storyId = await seedOpenStory(page, { holdEntryNarration: true });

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
    await expect(dialog.getByText(/no narration text/i)).toBeVisible();

    await dialog.getByRole("button", { name: /^continue$/i }).click();
    await expect(dialog.getByRole("alert")).toContainText(/no outgoing path/i);
    await expect(dialog.getByLabel("Last known position")).toBeVisible();
    await expect(dialog.getByText(/end of playtest path/i)).toHaveCount(0);
    await expect(page.locator('[data-play-open="true"]')).toHaveCount(1);
    await expect(page.locator('[data-save-blocked-by-play="true"]')).toHaveCount(1);

    await dialog.getByRole("button", { name: /^close$/i }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('[data-play-open="true"]')).toHaveCount(0);
    await expect(playButton).toBeEnabled();
    await expect(playButton).toBeFocused();

    const playFetchAgain = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await playButton.click();
    await playFetchAgain;
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('[data-play-open="true"]')).toHaveCount(0);
    await expect(playButton).toBeFocused();
  });
});