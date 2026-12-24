import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";

test.describe("basic story act scene", () => {
  test("author can add scenes, save, and reload three scenes", async ({ page }) => {
    const initialList = page.waitForResponse(
      (response) =>
        response.url().includes("/api/stories") &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await registerFreshAuthor(page);
    await initialList;

    const createResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/stories") &&
        response.request().method() === "POST" &&
        response.status() === 201,
    );
    await page.getByRole("button", { name: /^new story$/i }).first().click();
    const created = await createResponse;
    const createdBody = await created.json();
    const storyId = createdBody.properties.id as string;

    const openStory = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^open$/i }).click();
    await openStory;

    await expect(page).toHaveURL(new RegExp(`/stories/${storyId}$`));
    await expect(page.getByLabel(/act and scene graph/i)).toBeVisible();
    const addSceneButton = page.getByTestId("add-scene");
    await expect(addSceneButton).toBeVisible({ timeout: 15_000 });
    const outline = page.getByRole("tree", { name: /outline/i });
    await addSceneButton.scrollIntoViewIfNeeded();
    await addSceneButton.click();
    await expect(page.getByText(/unsaved changes/i)).toBeVisible();
    await expect(outline).toContainText("Scene 2");
    await addSceneButton.click();
    await expect(outline).toContainText("Scene 3");

    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    const saved = await saveResponse;
    const savedBody = await saved.json();
    const document = savedBody.properties.document as {
      scenes: Array<{ title: string }>;
      clientHints?: { editor?: { layout?: { actScene?: Record<string, unknown> } } };
    };
    expect(document.scenes.length).toBeGreaterThanOrEqual(3);
    expect(document.clientHints?.editor?.layout?.actScene).toBeTruthy();

    await page.reload();
    const reloadStory = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await reloadStory;

    await expect(page.getByRole("tree", { name: /outline/i })).toContainText("Scene 3");
    await expect(page.getByLabel(/act and scene graph/i)).toBeVisible();
  });
});