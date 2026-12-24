import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";

test.describe("basic story container scene fields", () => {
  test("author edits scene Name in Attributes and save persists", async ({ page }) => {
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

    await expect(page.getByRole("region", { name: /story workspace/i })).toBeVisible();
    await expect(page.getByLabel(/selected scene/i)).toBeVisible();

    const nameField = page.getByLabel(/^name/i);
    await nameField.fill("Harbor Watch");

    await expect(page.getByText(/unsaved changes/i)).toBeVisible();

    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    await saveResponse;

    await expect(page.getByText(/all changes saved/i)).toBeVisible();
  });
});