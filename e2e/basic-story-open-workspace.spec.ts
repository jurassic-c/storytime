import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";

test.describe("basic story open workspace", () => {
  test("author can open a story and see minimal workspace chrome", async ({
    page,
  }) => {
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

    await expect(page.getByText("Untitled story")).toBeVisible();

    const openStory = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^open$/i }).click();
    await openStory;

    await expect(page).toHaveURL(new RegExp(`/stories/${storyId}$`));
    await expect(page.getByText(/all changes saved/i)).toBeVisible();
    await expect(page.getByRole("tree", { name: /outline/i })).toContainText(
      "Act 1",
    );
    await expect(page.getByRole("tree", { name: /outline/i })).toContainText(
      "Scene entry",
    );
    await expect(page.getByRole("tree", { name: /outline/i })).toContainText(
      "Entry beat",
    );
    await expect(page.getByRole("link", { name: /your stories/i })).toBeVisible();
  });
});