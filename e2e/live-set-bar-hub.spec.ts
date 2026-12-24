import { expect, test } from "@playwright/test";

import {
  openStackedLiveSetFollowPathListeners,
  registerFreshAuthor,
  selectCanvasBeatAndOpenEditor,
} from "./auth-helpers";
import {
  openStoryWorkspace,
  seedBarHubPlayStory,
} from "./helpers/seed-story";

test.describe("live set bar hub scenario", () => {
  for (const width of [375, 1280] as const) {
    test.describe(`${width}px`, () => {
      test.use({ viewport: { width, height: 720 } });

      test("bar floor Live Set editor shows hub listener summaries", async ({ page }) => {
        test.setTimeout(120_000);
        await registerFreshAuthor(page);
        const { storyId, sceneId } = await seedBarHubPlayStory(page);

        if (width === 375) {
          await page.goto(`/stories/${storyId}/scenes/${sceneId}/beats`);
          await page.waitForResponse(
            (response) =>
              response.url().includes(`/api/stories/${storyId}`) &&
              response.request().method() === "GET" &&
              response.ok(),
          );
        } else {
          await openStoryWorkspace(page, storyId);
          await page
            .getByRole("tree", { name: /outline/i })
            .getByRole("button", { name: /scene entry/i })
            .click();
          await page.getByRole("button", { name: /edit beats/i }).click();
        }

        await selectCanvasBeatAndOpenEditor(page, /bar floor \(live\)/i);
        if (width < 1024) {
          await openStackedLiveSetFollowPathListeners(page);
        }
        await expect(
          page.getByRole("button", {
            name: /select listener 1: character enters location · story flag bar_phase not equals 2/i,
          }),
        ).toBeVisible();
      });

      test("playtest uses stage actions, conditional chain, and hub return", async ({ page }) => {
        test.setTimeout(120_000);
        await registerFreshAuthor(page);
        const { storyId } = await seedBarHubPlayStory(page);
        await openStoryWorkspace(page, storyId);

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
        await expect
          .poll(async () => dialog.getByLabel(/alice — stage action/i).isVisible(), {
            timeout: 30_000,
          })
          .toBe(true);

        const aliceSelect = dialog.getByLabel(/alice — stage action/i);
        await aliceSelect.selectOption({ label: "Move to Booth A" });
        await expect
          .poll(async () => dialog.getByText(/welcome back to the bar floor/i).isVisible(), {
            timeout: 30_000,
          })
          .toBe(true);
      });
    });
  }
});