import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import { continueFromEntryNarration } from "./helpers/story-player-reference-fixture";
import {
  createReferenceCrossSceneDocument,
  createStoryViaApi,
  openStoryWorkspace,
  putStoryDocument,
} from "./helpers/seed-story";

test.describe("scene tension level play", () => {
  test.beforeEach(async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1280, height: 720 });
    await registerFreshAuthor(page);
  });

  test("author tension level attribute enables gated play path", async ({ page }) => {
    const { storyId, title } = await createStoryViaApi(page);
    const document = createReferenceCrossSceneDocument(storyId, {
      durationMs: 300,
      tensionLevelPathGate: true,
    });
    await putStoryDocument(page, storyId, title, document);
    await openStoryWorkspace(page, storyId);

    await page.getByRole("button", { name: /add scene field/i }).click();
    await page.getByLabel(/^label$/i).fill("Tension level");
    await page.getByLabel(/^machine name$/i).fill("tension_level");
    await page.getByLabel(/^value type$/i).selectOption("integer");
    await page.getByRole("button", { name: /add field/i }).click();

    await page.getByLabel(/^tension level$/i).fill("3");

    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    await saveResponse;

    const validationResponse = await page.request.get(`/api/stories/${storyId}/validation`);
    expect(validationResponse.ok()).toBe(true);
    const validationBody = await validationResponse.json();
    expect(validationBody.properties.errors ?? []).toHaveLength(0);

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
    await continueFromEntryNarration(dialog);
    const position = dialog.getByLabel("Current position");
    await expect(position).toContainText(/choice beat/i, { timeout: 20_000 });

    const gatedOption = dialog.getByRole("button", { name: /B/i });
    await expect(gatedOption).toBeEnabled({ timeout: 15_000 });
    await gatedOption.click();
    await expect(dialog.getByLabel("Current position")).toContainText(/scene 3/i, {
      timeout: 10_000,
    });
  });
});