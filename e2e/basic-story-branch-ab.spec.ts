import { expect, test } from "@playwright/test";

import {
  addBeatFromMenu,
  openBeatEditorFromToolbar,
  registerFreshAuthor,
  returnToSceneBeatGraphAfterReload,
  selectCanvasBeatAndOpenEditor,
} from "./auth-helpers";

test.describe("basic story cross-scene branch A/B", () => {
  test("author can wire choice A/B to other scenes entry beats and sees Goes to validation errors", async ({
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

    const addSceneButton = page.getByTestId("add-scene");
    await addSceneButton.scrollIntoViewIfNeeded();
    await addSceneButton.click();
    await addSceneButton.click();
    await expect(page.getByRole("tree", { name: /outline/i })).toContainText("Scene 3");

    const scenesSaveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    await scenesSaveResponse;

    await page
      .getByRole("tree", { name: /outline/i })
      .getByRole("button", { name: /scene entry/i })
      .click();
    await page.getByRole("button", { name: /edit beats/i }).click();
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible();

    await addBeatFromMenu(page, "choice");
    await selectCanvasBeatAndOpenEditor(page, /choice beat/i);
    await expect(page.getByRole("button", { name: /add option/i })).toBeVisible({
      timeout: 15_000,
    });

    await page.getByRole("button", { name: /add option/i }).click();
    await page.getByLabel(/option label/i).last().fill("A");
    await page
      .getByLabel(/^goes to$/i)
      .last()
      .selectOption({ label: "Entry beat — Scene 2 — Scene 2 entry" });

    await page.getByRole("button", { name: /add option/i }).click();
    await page.getByLabel(/option label/i).last().fill("B");
    await page
      .getByLabel(/^goes to$/i)
      .last()
      .selectOption({ label: "Entry beat — Scene 3 — Scene 3 entry" });

    const saveOkResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    await saveOkResponse;

    await page.reload();
    const reloadStory = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await reloadStory;

    await returnToSceneBeatGraphAfterReload(page);
    await page
      .getByRole("tree", { name: /outline/i })
      .getByRole("button", { name: /^choice beat$/i })
      .click();
    await openBeatEditorFromToolbar(page);
    await expect(page.getByLabel(/option label/i).first()).toHaveValue("A");

    await page.getByRole("button", { name: /add option/i }).click();
    await page.getByLabel(/option label/i).last().fill("C");

    const saveWithErrorResponse = page.waitForResponse(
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
    await saveWithErrorResponse;
    const validation = await validationResponse;
    const validationBody = await validation.json();
    expect(validationBody.properties.errors?.length).toBeGreaterThan(0);

    await expect(page.getByRole("region", { name: /validation/i })).toBeVisible();
    await expect(page.getByText(/no goes to target/i)).toBeVisible();
  });
});