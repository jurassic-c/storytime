import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";

test.describe("scene beat graph parent scene attributes", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("author edits parent scene Name in left Attributes on beat graph, save persists", async ({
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
    await page.getByRole("button", { name: /edit beats/i }).click();
    await expect(page).toHaveURL(new RegExp(`/stories/${storyId}/scenes/.+/beats$`));
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible();

    const beatGraphColumn = page.getByRole("complementary", { name: /beat graph/i });
    const nameField = beatGraphColumn.getByLabel(/^name/i);
    await nameField.fill("Harbor watch");

    await expect(page.getByText(/unsaved changes/i)).toBeVisible();

    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    const saved = await saveResponse;
    const savedBody = await saved.json();
    const savedScene = savedBody.properties.document.scenes[0];
    expect(savedScene?.name ?? savedScene?.title).toBe("Harbor watch");

    const reloadStory = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await page.reload();
    await reloadStory;

    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible();
    await expect(page.getByRole("complementary", { name: /beat graph/i }).getByLabel(/^name/i)).toHaveValue(
      "Harbor watch",
    );
  });
});