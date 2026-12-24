import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import {
  createConvertedDialogDocument,
  createStoryViaApi,
  putStoryDocument,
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

test.describe("dialog lines save and play", () => {
  test.beforeEach(async ({ page }) => {
    test.setTimeout(180_000);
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

  test("plays seeded dialog lines and advances on the plain exit", async ({ page }) => {
    const { storyId, title } = await createStoryViaApi(page);

    const document = createConvertedDialogDocument(storyId, {
      nodes: [
        { id: `${storyId}_line_1`, text: "Seeded first line." },
        { id: `${storyId}_line_2`, text: "Seeded second line." },
      ],
    });

    await putStoryDocument(page, storyId, title, document);

    await page.goto(`/stories/${storyId}/scenes/${document.entry.sceneId}/beats`);
    await page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );

    const player = await openPlayModal(page, storyId);

    await expect(player.getByText("Seeded first line.")).toBeVisible();
    await expect(player.getByText("Narrator")).toBeVisible();
    await player.getByRole("button", { name: /^continue$/i }).click();
    await expect(player.getByRole("list", { name: /conversation so far/i })).toBeVisible();
    await expect(player.getByText("Seeded second line.")).toBeVisible();
    await player.getByRole("button", { name: /^continue$/i }).click();

    const position = player.getByLabel("Current position");
    await expect(position).toContainText(/after dialog/i, { timeout: 15_000 });
    await expect(player.getByText(/after\./i)).toBeVisible();
  });
});