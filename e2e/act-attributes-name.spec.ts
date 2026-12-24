import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";

test.describe("story workspace act attributes", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("author selects act on graph, edits Name in Attributes, save persists", async ({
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

    await expect(page.getByRole("region", { name: /story workspace/i })).toBeVisible({
      timeout: 15_000,
    });

    const outline = page.getByRole("tree", { name: /outline/i });
    await outline.getByRole("button", { name: /act 1, go to act \/ scene graph/i }).click();

    const attributesRegion = page.getByLabel(/selected scene/i);
    const nameField = attributesRegion.getByLabel(/^name/i);
    await nameField.fill("Act I — The crossing");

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
    const savedAct = savedBody.properties.document.acts[0];
    expect(savedAct?.name ?? savedAct?.title).toBe("Act I — The crossing");

    const reloadStory = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await page.reload();
    await reloadStory;

    await expect(page.getByRole("region", { name: /story workspace/i })).toBeVisible({
      timeout: 15_000,
    });
    await page
      .getByRole("tree", { name: /outline/i })
      .getByRole("button", {
        name: /act i — the crossing, go to act \/ scene graph/i,
      })
      .click();
    await expect(attributesRegion.getByLabel(/^name/i)).toHaveValue(
      "Act I — The crossing",
    );
  });
});