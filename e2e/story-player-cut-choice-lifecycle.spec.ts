import { expect, test } from "@playwright/test";

import {
  openBeatEditorFromOutlineRow,
  registerFreshAuthor,
  selectCanvasBeatAndOpenEditor,
} from "./auth-helpers";
import { continueFromEntryNarration } from "./helpers/story-player-reference-fixture";
import {
  openStoryWorkspace,
  seedCutChoiceLifecycleStory,
  seedReferenceCrossSceneStory,
} from "./helpers/seed-story";

test.describe("story player cut and choice lifecycle", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test.beforeEach(async ({ page }) => {
    test.setTimeout(180_000);
    await registerFreshAuthor(page);
  });

  test("play advances through a converted cut to the after beat", async ({ page }) => {
    await seedCutChoiceLifecycleStory(page);

    const playButton = page.getByRole("button", { name: /play story/i });
    await expect(playButton).toBeEnabled({ timeout: 15_000 });
    const playFetch = page.waitForResponse(
      (response) =>
        response.url().includes("/api/stories") &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await playButton.click();
    await playFetch;

    const dialog = page.getByRole("dialog", { name: /story player/i });
    await expect(dialog).toBeVisible({ timeout: 15_000 });
    await expect(dialog).toContainText(/lobby opening/i);

    const onStage = dialog.getByLabel("On stage", { exact: true });
    await expect(onStage).toContainText(/Diner lobby/i);

    await dialog.getByRole("button", { name: /^continue$/i }).click();

    await expect(onStage).toContainText(/Booth close-up/i);
    await expect(dialog).toContainText(/after the camera cut/i);
    await expect(dialog.getByLabel("Current position")).toContainText(/after cut/i);
  });

  test("choice option advances to the branch scene entry", async ({ page }) => {
    const storyId = await seedReferenceCrossSceneStory(page, { durationMs: 300 });

    await openStoryWorkspace(page, storyId);

    const playButton = page.getByRole("button", { name: /play story/i });
    await expect(playButton).toBeEnabled({ timeout: 15_000 });
    await playButton.click();

    const dialog = page.getByRole("dialog", { name: /story player/i });
    await continueFromEntryNarration(dialog);
    await expect(dialog.getByText(/choice beat/i)).toBeVisible({ timeout: 15_000 });

    await dialog.getByRole("button", { name: /^A$/ }).click();
    await expect(dialog.getByLabel("Current position")).toContainText(/scene 2/i, {
      timeout: 10_000,
    });
    await expect(dialog).toContainText(/you took the alley/i);
  });
});

test.describe("cut lifecycle editor Emitted at 1280px", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test.beforeEach(async ({ page }) => {
    test.setTimeout(180_000);
    await registerFreshAuthor(page);
  });

  test("shows cut Beat enters and Beat ends labels", async ({ page }) => {
    const { storyId, sceneId } = await seedCutChoiceLifecycleStory(page);

    await page.goto(`/stories/${storyId}/scenes/${sceneId}/beats`);
    await page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await openBeatEditorFromOutlineRow(page, "Cut to booth");

    await expect(page.getByText("Emitted by this beat")).toBeVisible();
    await expect(page.getByText("Beat enters")).toBeVisible();
    await expect(page.getByText("Beat ends")).toBeVisible();
  });
});

test.describe("cut lifecycle editor Emitted at 375px", () => {
  test.use({ viewport: { width: 375, height: 720 } });

  test.beforeEach(async ({ page }) => {
    test.setTimeout(180_000);
    await registerFreshAuthor(page);
  });

  test("shows cut Beat enters and Beat ends labels", async ({ page }) => {
    const { storyId, sceneId } = await seedCutChoiceLifecycleStory(page);

    await page.goto(`/stories/${storyId}/scenes/${sceneId}/beats`);
    await page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await selectCanvasBeatAndOpenEditor(page, /cut to booth/i);

    await expect(page.getByText("Emitted by this beat")).toBeVisible();
    await page.getByText("Emitted by this beat").click();
    await expect(page.getByText("Beat enters")).toBeVisible();
    await expect(page.getByText("Beat ends")).toBeVisible();
  });
});