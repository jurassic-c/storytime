import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";

test.describe("story settings attributes", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("author edits Name in settings, Story ID stays read-only with copy", async ({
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

    await page.getByRole("button", { name: /story settings/i }).click();

    await expect(page.getByRole("heading", { name: /^story settings$/i })).toBeVisible();
    const settings = page.locator("main").filter({
      has: page.getByRole("heading", { name: /^story settings$/i }),
    });

    const nameField = settings.getByLabel(/^name/i);
    await nameField.fill("Moonlit Crossing");

    const idField = settings.getByLabel(/^id/i);
    await expect(idField).toHaveValue(storyId);
    await expect(idField).toHaveAttribute("readonly", "");

    await settings.getByRole("button", { name: /copy id/i }).click();

    await page.getByRole("button", { name: /^close$/i }).click();

    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    const saved = await saveResponse;
    const savedBody = await saved.json();
    expect(savedBody.properties.document.id).toBe(storyId);
    expect(savedBody.properties.document.title).toBe("Moonlit Crossing");
    expect(savedBody.properties.title).toBe("Moonlit Crossing");

    const reloadStory = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await page.reload();
    await reloadStory;

    await page.getByRole("button", { name: /story settings/i }).click();
    await expect(settings.getByLabel(/^name/i)).toHaveValue("Moonlit Crossing");
    await expect(settings.getByLabel(/^id/i)).toHaveValue(storyId);
  });
});