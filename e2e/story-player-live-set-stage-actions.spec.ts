import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import {
  createStoryViaApi,
  createBarHubPlayDocument,
  openStoryWorkspace,
  putStoryDocument,
} from "./helpers/seed-story";

for (const width of [375, 1280] as const) {
  test.describe(`story player Live Set stage actions @ ${width}px`, () => {
    test.use({ viewport: { width, height: 720 } });

    test("shows stage action dropdowns on Live Set only and applies enter/move", async ({
      page,
    }) => {
      test.setTimeout(120_000);
      await registerFreshAuthor(page);
      const { storyId, title, document: base } = await createStoryViaApi(page);
      const document = createBarHubPlayDocument(storyId, base);
      await putStoryDocument(page, storyId, title, document);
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
        .poll(async () => dialog.getByText(/live on stage/i).isVisible(), { timeout: 30_000 })
        .toBe(true);
      await expect(dialog.getByLabel(/alice — stage action/i)).toBeVisible();
      await expect(dialog.getByLabel(/bob — stage action/i)).toBeVisible();
      await expect(dialog.getByText(/beat attributes \(read-only\)/i)).toBeVisible();

      const bobSelect = dialog.getByLabel(/bob — stage action/i);
      await bobSelect.selectOption({ label: "Enter set" });
      await expect(
        dialog.getByText(/bob · on stage without a specific location/i),
      ).toBeVisible();

      const aliceSelect = dialog.getByLabel(/alice — stage action/i);
      await aliceSelect.selectOption({ label: "Move to Booth A" });
      await expect
        .poll(async () => (await dialog.getByLabel(/alice — stage action/i).count()) === 0, {
          timeout: 15_000,
        })
        .toBe(true);
    });
  });
}