import { expect, test } from "@playwright/test";

import {
  addBeatFromMenu,
  registerFreshAuthor,
  selectCanvasBeatAndOpenEditor,
} from "./auth-helpers";

test.describe("delete scene and beat", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("author can delete a second scene and beat after confirm; cancel keeps them", async ({
    page,
  }) => {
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

    const openStory = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^open$/i }).click();
    await openStory;

    const outline = page.getByRole("tree", { name: /outline/i });
    await page.getByTestId("add-scene").click();
    await expect(outline).toContainText("Scene 2");

    await page.getByTestId("delete-scene").click();
    await page.getByTestId("delete-cancel").click();
    await expect(outline).toContainText("Scene 2");

    await page.getByTestId("delete-scene").click();
    await page.getByTestId("delete-confirm").click();
    await expect(outline).not.toContainText("Scene 2");
    await expect(page.getByText(/unsaved changes/i)).toBeVisible();

    const saveAfterScene = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    const savedScene = await saveAfterScene;
    const savedSceneBody = await savedScene.json();
    const docAfterScene = savedSceneBody.properties.document as { scenes: unknown[] };
    expect(docAfterScene.scenes.length).toBe(1);

    await page.reload();
    await page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await expect(outline).not.toContainText("Scene 2");

    await page.getByRole("button", { name: /edit beats/i }).click();
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible();

    await addBeatFromMenu(page, "narration");
    await selectCanvasBeatAndOpenEditor(page, /narration beat 2/i);
    const deleteBeatButton = page.getByTestId("delete-beat");
    await expect(deleteBeatButton).toBeVisible({ timeout: 15_000 });

    await deleteBeatButton.click();
    await page.getByTestId("delete-cancel").click();

    await deleteBeatButton.click();
    await page.getByTestId("delete-confirm").click();
    await expect(page).toHaveURL(/\/beats$/);
    await expect(page.getByText(/unsaved changes/i)).toBeVisible();

    const saveAfterBeat = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    const savedBeat = await saveAfterBeat;
    const savedBeatBody = await savedBeat.json();
    const sceneIdFromUrl = page.url().match(/scenes\/([^/]+)\/beats/)?.[1];
    const docAfterBeat = savedBeatBody.properties.document as {
      beats: Array<{ sceneId: string }>;
    };
    const sceneBeats = docAfterBeat.beats.filter(
      (beat) => beat.sceneId === sceneIdFromUrl,
    );
    expect(sceneBeats.length).toBe(1);

    await page.reload();
    await page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await page
      .getByRole("tree", { name: /outline/i })
      .getByRole("button", { name: /entry beat/i })
      .click();
    const accordion = page.locator("details").filter({ hasText: /highlighted beat/i });
    if (await accordion.isVisible()) {
      await accordion.locator("summary").click();
    }
    await expect(page.getByTestId("delete-beat")).toBeDisabled();
  });
});