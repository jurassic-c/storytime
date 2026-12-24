import { expect, test } from "@playwright/test";

import {
  addBeatFromMenu,
  backToSceneGraphFromBeatEditor,
  registerFreshAuthor,
  selectCanvasBeatAndOpenEditor,
} from "./auth-helpers";

test.describe("basic story validation drawer and mobile", () => {
  test("author sees validation drawer, fixes dangling Goes to, and uses stacked scene workspace", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 1280, height: 720 });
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

    await page.getByRole("button", { name: /^open$/i }).click();
    await page
      .getByRole("tree", { name: /outline/i })
      .getByRole("button", { name: /scene entry/i })
      .click();
    await page.getByRole("button", { name: /edit beats/i }).click();

    await addBeatFromMenu(page, "choice");
    await selectCanvasBeatAndOpenEditor(page, /choice beat/i);
    await expect(page.getByRole("button", { name: /add option/i })).toBeVisible({
      timeout: 15_000,
    });

    await page.getByRole("button", { name: /add option/i }).click();
    await page.getByLabel(/option label/i).last().fill("A");
    await backToSceneGraphFromBeatEditor(page);

    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    const validationResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}/validation`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    await saveResponse;
    await validationResponse;

    await expect(page.getByRole("region", { name: /validation/i })).toBeVisible();
    await expect(page.getByText(/no goes to target/i)).toBeVisible();

    await page.setViewportSize({ width: 375, height: 812 });
    const reloadStory = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await page.reload();
    await reloadStory;

    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("dialog", { name: /inspector/i })).toBeHidden();
    await expect(page.getByRole("button", { name: /^outline$/i })).toBeVisible();
    await page.getByRole("button", { name: /^outline$/i }).click();
    await page
      .getByRole("tree", { name: /outline/i })
      .getByRole("button", { name: "Choice beat", exact: true })
      .click();
    await expect(page.getByText(/highlighted beat — choice beat/i)).toBeVisible();
    await page
      .getByRole("region", { name: /scene workspace/i })
      .getByRole("button", { name: /^open beat$/i })
      .click();
    await expect(page.getByRole("region", { name: /beat editor/i })).toBeVisible();

    const goesTo = page.getByLabel(/^goes to$/i).first();
    await goesTo.scrollIntoViewIfNeeded();
    await goesTo.selectOption({ index: 1 });

    const saveFixed = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    const validationAfterFix = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}/validation`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    await saveFixed;
    const validation = await validationAfterFix;
    const validationBody = await validation.json();
    expect(validationBody.properties.errors?.length ?? 0).toBe(0);
    await expect(page.getByText(/validation error/i)).toBeHidden();
  });
});