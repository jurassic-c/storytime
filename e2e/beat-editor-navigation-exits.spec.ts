import { expect, test } from "@playwright/test";

import {
  addBeatFromMenu,
  openBeatEditorFromToolbar,
  registerFreshAuthor,
  selectCanvasBeatAndOpenEditor,
} from "./auth-helpers";

test.describe("beat editor navigation exits", () => {
  test("outline beat single-click exits beat editor with highlight (BR-18)", async ({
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
    const storyId = (await created.json()).properties.id as string;

    await page.getByRole("button", { name: /^open$/i }).click();
    await page.getByRole("button", { name: /edit beats/i }).click();
    await expect(page).toHaveURL(new RegExp(`/stories/${storyId}/scenes/.+/beats$`));

    await addBeatFromMenu(page, "choice");
    await selectCanvasBeatAndOpenEditor(page, /choice beat/i);
    await expect(page.getByRole("region", { name: /beat editor/i })).toBeVisible();

    const outline = page.getByRole("tree", { name: /outline/i });
    await outline.getByRole("button", { name: "Entry beat", exact: true }).click();

    await expect(page).toHaveURL(new RegExp(`/stories/${storyId}/scenes/.+/beats$`));
    await expect(page.getByRole("region", { name: /scene workspace/i })).toBeVisible();
    await expect(
      outline.getByRole("button", { name: "Entry beat", exact: true }),
    ).toHaveAttribute("aria-current", "true");
  });

  test("browser back after cross-scene open from beat editor keeps draft on scene graph (T-18)", async ({
    page,
  }) => {
    test.setTimeout(120_000);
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
    const storyId = (await created.json()).properties.id as string;

    await page.getByRole("button", { name: /^open$/i }).click();
    const addSceneButton = page.getByTestId("add-scene");
    await addSceneButton.scrollIntoViewIfNeeded();
    await addSceneButton.click();

    const scenesSaveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    await scenesSaveResponse;

    await page.getByRole("button", { name: /edit beats/i }).click();
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible();

    await page.getByRole("button", { name: /narration beat entry beat/i }).first().click();
    await openBeatEditorFromToolbar(page);
    await page.getByLabel("Narration text", { exact: true }).fill("T-18 draft survives back.");

    const outline = page.getByRole("tree", { name: /outline/i });
    const sceneTwoRow = outline
      .getByRole("button", { name: /^scene 2$/i })
      .locator('xpath=ancestor::*[@role="treeitem"][1]');
    await sceneTwoRow
      .locator('xpath=following-sibling::*[@role="treeitem"][1]')
      .getByRole("button", { name: /^open beat$/i })
      .click();

    await expect(page).toHaveURL(
      new RegExp(`/stories/${storyId}/scenes/.+/beats/.+`),
    );
    await expect(page.getByRole("region", { name: /beat editor/i })).toBeVisible();

    await page.goBack();

    await expect(page).toHaveURL(new RegExp(`/stories/${storyId}/scenes/.+/beats$`));
    await expect(page.getByRole("region", { name: /scene workspace/i })).toBeVisible();
    await expect(page.getByText(/unsaved changes/i)).toBeVisible();

    await page.getByTestId("beat-canvas-toolbar").getByRole("button", { name: /^open beat$/i }).click();
    await expect(page.getByLabel("Narration text", { exact: true })).toHaveValue(
      "T-18 draft survives back.",
    );
  });
});