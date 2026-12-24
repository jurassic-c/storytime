import { expect, test } from "@playwright/test";

import {
  addBeatFromMenu,
  connectBeatsOnCanvas,
  fillTimerDuration,
  registerFreshAuthor,
  selectCanvasBeatAndOpenEditor,
} from "./auth-helpers";

test.describe("timer beat author play", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("play advances to held narration after the timer duration", async ({ page }) => {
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
    const createdBody = await created.json();
    const storyId = createdBody.properties.id as string;

    await page.getByRole("button", { name: /^open$/i }).click();
    await page.getByRole("button", { name: /edit beats/i }).click();

    await selectCanvasBeatAndOpenEditor(page, /narration beat entry beat/i);
    await page.getByRole("checkbox", { name: /show continue button/i }).check();
    const entrySaveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    await entrySaveResponse;

    await page.getByRole("link", { name: /back to scene graph/i }).click();

    await addBeatFromMenu(page, "timer");
    await selectCanvasBeatAndOpenEditor(page, /timer beat/i);
    await fillTimerDuration(page, 1);

    const timerSaveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    await timerSaveResponse;

    await page.getByRole("link", { name: /back to scene graph/i }).click();

    await addBeatFromMenu(page, "narration");
    await selectCanvasBeatAndOpenEditor(page, /narration beat 3/i);
    await page
      .getByLabel("Narration text", { exact: true })
      .fill("After the wait, you read this.");
    await page.getByRole("checkbox", { name: /show continue button/i }).check();
    const narration2SaveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    await narration2SaveResponse;

    await page.getByRole("link", { name: /back to scene graph/i }).click();

    await connectBeatsOnCanvas(page, /narration beat entry beat/i, /timer beat/i);
    await connectBeatsOnCanvas(page, /timer beat/i, /narration beat 3/i);

    const graphSaveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    await graphSaveResponse;

    const playButton = page.getByRole("button", { name: /play story/i });
    await expect(playButton).toBeEnabled({ timeout: 15_000 });

    const playFetch = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await playButton.click();
    await playFetch;

    const dialog = page.getByRole("dialog", { name: /story player/i });
    await expect(dialog).toBeVisible();

    await dialog.getByRole("button", { name: /^continue$/i }).click();

    // Real-time wait: Timer beat completion is the behavior under test.
    await expect(dialog.getByText(/after the wait, you read this/i)).toBeVisible({
      timeout: 15_000,
    });
    await expect(dialog.getByLabel(/current position/i)).toContainText(/narration beat 3/i);
  });
});