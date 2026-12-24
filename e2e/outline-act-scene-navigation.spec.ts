import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";

test.describe("outline act and scene canvas navigation", () => {
  test("act row returns to story view and scene double-click opens beat graph", async ({
    page,
  }) => {
    test.setTimeout(90_000);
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
    const storyId = (await created.json()).properties.id as string;

    await page.getByRole("button", { name: /^open$/i }).click();
    await expect(page).toHaveURL(new RegExp(`/stories/${storyId}$`));
    await expect(page.getByLabel(/act and scene graph/i)).toBeVisible();

    await page.getByRole("button", { name: /edit beats/i }).click();
    await expect(page).toHaveURL(
      new RegExp(`/stories/${storyId}/scenes/.+/beats$`),
    );
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible();

    const outline = page.getByRole("tree", { name: /outline/i });
    await outline
      .getByRole("button", { name: /act 1, go to act \/ scene graph/i })
      .click();
    await expect(page).toHaveURL(new RegExp(`/stories/${storyId}$`));
    await expect(page.getByLabel(/act and scene graph/i)).toBeVisible();

    const sceneNode = page
      .locator(".react-flow__node")
      .filter({ hasText: "Scene entry" });
    await sceneNode.dblclick();
    await expect(page).toHaveURL(
      new RegExp(`/stories/${storyId}/scenes/.+/beats$`),
    );
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible();
  });
});