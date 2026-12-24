import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import { seedOpenStory } from "./helpers/seed-story";

test.describe("story player start failure", () => {
  test("Try again recovers after an aborted play GET", async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 1280, height: 720 });

    await registerFreshAuthor(page);
    const storyId = await seedOpenStory(page, { holdEntryNarration: true });

    const playButton = page.getByRole("button", { name: /play story/i });
    await expect(playButton).toBeEnabled();

    let playGetAttempts = 0;
    await page.route(`**/api/stories/${storyId}`, async (route) => {
      if (route.request().method() !== "GET") {
        await route.continue();
        return;
      }
      playGetAttempts += 1;
      if (playGetAttempts === 1) {
        await route.abort("failed");
        return;
      }
      await route.continue();
    });

    await playButton.click();

    const dialog = page.getByRole("dialog", { name: /story player/i });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByText(/couldn't start playtest/i),
    ).toBeVisible();

    const tryAgain = dialog.getByRole("button", { name: /^try again$/i });
    await expect(tryAgain).toBeFocused();

    await tryAgain.click();
    await expect(dialog.getByText(/no narration text/i)).toBeVisible();
  });
});