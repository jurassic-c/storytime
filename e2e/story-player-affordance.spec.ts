import { expect, test } from "@playwright/test";

import {
  addBeatFromMenu,
  registerFreshAuthor,
  selectCanvasBeatAndOpenEditor,
} from "./auth-helpers";

test.describe("story player affordance", () => {
  test("enables Play on saved valid story on act/scene and beat routes", async ({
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

    const openStoryResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^open$/i }).click();
    const openedStory = await openStoryResponse;
    const openedBody = await openedStory.json();
    const openedActions = (openedBody.actions ?? []).map(
      (action: { name: string }) => action.name,
    );
    expect(openedActions).toContain("play");

    const playButton = page.getByRole("button", { name: /play story/i });
    await expect(playButton).toHaveCount(1);
    await expect(playButton).toBeEnabled();

    await page
      .getByRole("tree", { name: /outline/i })
      .getByRole("button", { name: /scene entry/i })
      .click();
    await page.getByRole("button", { name: /edit beats/i }).click();
    await expect(playButton).toHaveCount(1);
    await expect(playButton).toBeEnabled();

    const playFetch = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await playButton.click();
    await playFetch;
    await expect(page.getByRole("dialog", { name: /story player/i })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("disables Play when workspace has unsaved edits", async ({ page }) => {
    test.setTimeout(60_000);
    await registerFreshAuthor(page);

    const createResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/stories") &&
        response.request().method() === "POST" &&
        response.status() === 201,
    );
    await page.getByRole("button", { name: /^new story$/i }).first().click();
    await createResponse;

    await page.getByRole("button", { name: /^open$/i }).click();

    await page.getByRole("button", { name: /story settings/i }).click();
    await page.getByLabel(/^name/i).fill("Dirty draft title");
    await page.getByRole("button", { name: /^close$/i }).click();

    const playButton = page.getByRole("button", { name: /play story/i });
    await expect(playButton).toBeDisabled();
    await expect(playButton).toHaveAttribute("aria-describedby", /.+/);
  });

  test("disables Play when persisted validation has errors", async ({ page }) => {
    test.setTimeout(90_000);
    await registerFreshAuthor(page);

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
    await page.getByRole("button", { name: /add option/i }).click();
    await page.getByLabel(/option label/i).last().fill("A");

    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    const saved = await saveResponse;
    const savedBody = await saved.json();
    const actionNames = (savedBody.actions ?? []).map(
      (action: { name: string }) => action.name,
    );
    expect(actionNames).not.toContain("play");

    const playButton = page.getByRole("button", { name: /play story/i });
    await expect(playButton).toBeDisabled();
  });

  test("keeps Play enabled when only validation warnings are present", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await registerFreshAuthor(page);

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

    await addBeatFromMenu(page, "liveSet");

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
    const validation = await validationResponse;
    const validationBody = await validation.json();
    expect(validationBody.properties.warnings?.length ?? 0).toBeGreaterThan(0);
    expect(validationBody.properties.errors ?? []).toHaveLength(0);

    const playButton = page.getByRole("button", { name: /play story/i });
    await expect(playButton).toBeEnabled();
  });
});