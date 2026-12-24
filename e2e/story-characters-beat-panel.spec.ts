import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";

test.describe("story characters beat panel", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("create on beat editor saves and mirrors scene panel after reload", async ({ page }) => {
    test.setTimeout(120_000);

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
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible();

    await page.getByTestId("beat-canvas-toolbar").getByRole("button", { name: /^open beat$/i }).click();
    await expect(page.getByRole("region", { name: /beat editor/i })).toBeVisible();
    await expect(page.getByText(/same cast as this scene/i)).toBeVisible();

    const charactersColumn = page.getByRole("complementary", { name: /^characters$/i });
    await charactersColumn.getByRole("button", { name: /^create character$/i }).click();
    const dialog = page.getByRole("dialog", { name: /^create character$/i });
    await dialog.getByLabel(/^name$/i).fill("Blake");
    await dialog.getByRole("button", { name: /^create character$/i }).click();
    await expect(charactersColumn.getByText("blake", { exact: true })).toBeVisible();

    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    const saved = await saveResponse;
    const savedScene = (await saved.json()).properties.document.scenes[0];
    expect(savedScene.attachedCharacterIds).toEqual(["blake"]);

    await page.getByRole("link", { name: /back to scene graph/i }).click();
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible();
    const beatGraphColumn = page.getByRole("complementary", { name: /beat graph/i });
    await expect(beatGraphColumn.getByText("blake", { exact: true })).toBeVisible();

    await page.reload();
    await page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible();
    await expect(
      page.getByRole("complementary", { name: /beat graph/i }).getByText("blake", { exact: true }),
    ).toBeVisible();
  });
});