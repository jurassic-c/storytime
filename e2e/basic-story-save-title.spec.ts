import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";

test.describe("basic story save title", () => {
  test("author can save story title and see it after reopen", async ({ page }) => {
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
    await page.getByRole("button", { name: /story settings/i }).click();
    const titleField = page.getByLabel(/^name/i);
    await titleField.fill("Moonlit Crossing");
    await expect(page.getByLabel(/^version$/i)).toHaveValue("1.0.0");
    await page.getByRole("button", { name: /^close$/i }).click();

    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    await saveResponse;
    await expect(page.getByText(/all changes saved/i)).toBeVisible();

    await page.getByRole("link", { name: /your stories/i }).click();
    await expect(page.getByText("Moonlit Crossing")).toBeVisible();

    const reopenStory = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^open$/i }).click();
    await reopenStory;

    await expect(page.getByRole("navigation", { name: /story location/i })).toContainText(
      "Moonlit Crossing",
    );
    await expect(page.getByRole("tree", { name: /outline/i })).toContainText(
      "Scene entry",
    );
  });
});