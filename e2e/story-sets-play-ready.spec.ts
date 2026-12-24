import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import {
  createStoryViaApi,
  putStoryDocument,
  seedTwoSceneSetAssignmentGap,
} from "./helpers/seed-story";

test.describe("story sets play-ready gating", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("play disabled until all scenes have attached active sets", async ({ page }) => {
    test.setTimeout(120_000);

    await registerFreshAuthor(page);

    const { storyId, title, document } = await createStoryViaApi(page);
    const { document: seeded, sceneTwoId } = seedTwoSceneSetAssignmentGap(document);
    await putStoryDocument(page, storyId, title, seeded);

    const storyLoad = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok() &&
        !response.url().includes("/validation"),
    );
    await page.goto(`/stories/${storyId}/scenes/${sceneTwoId}/beats`);
    await storyLoad;
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible();

    await expect(page.getByRole("button", { name: /play story/i })).toBeDisabled();

    const beatGraphColumn = page.getByRole("complementary", { name: /beat graph/i });
    await beatGraphColumn.getByRole("button", { name: /^attach existing set$/i }).click();
    const attachDialog = page.getByRole("dialog", { name: /attach set to this scene/i });
    await attachDialog.locator('[role="listbox"] [role="option"]').first().click();
    await attachDialog.getByRole("button", { name: /^attach set$/i }).click();

    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    await saveResponse;

    const storyReload = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok() &&
        !response.url().includes("/validation"),
    );
    await page.reload();
    await storyReload;
    const reloaded = await page.request.get(`/api/stories/${storyId}`);
    expect(reloaded.ok()).toBe(true);
    const body = await reloaded.json();
    const playAction = (body.actions ?? []).find(
      (action: { name: string }) => action.name === "play",
    );
    expect(playAction).toBeDefined();

    await expect(page.getByRole("button", { name: /play story/i })).toBeEnabled();
  });
});