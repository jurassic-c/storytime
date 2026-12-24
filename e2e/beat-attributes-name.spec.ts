import { expect, test } from "@playwright/test";

import {
  addBeatFromMenu,
  openBeatEditorFromToolbar,
  registerFreshAuthor,
  selectCanvasBeatAndOpenEditor,
} from "./auth-helpers";

test.describe("beat editor attributes", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("author edits beat Name in Attributes and save persists", async ({ page }) => {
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

    await page.getByRole("button", { name: /edit beats/i }).click();
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible({ timeout: 15_000 });
    await openBeatEditorFromToolbar(page);

    const attributesRegion = page.getByRole("complementary", { name: /^attributes$/i });
    const nameField = attributesRegion.getByLabel(/^name/i);
    await nameField.fill("Bridge watch");
    await expect(page.getByRole("heading", { level: 2, name: "Bridge watch" })).toBeVisible();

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
    const savedDoc = savedBody.properties.document;
    const entryBeat = savedDoc.beats.find(
      (beat: { id: string }) => beat.id === savedDoc.entry.beatId,
    );
    expect(entryBeat?.name ?? entryBeat?.title).toBe("Bridge watch");

    await page.reload();
    await expect(page.getByRole("region", { name: /beat editor/i })).toBeVisible({
      timeout: 15_000,
    });

    await expect(
      page.getByRole("complementary", { name: /^attributes$/i }).getByLabel(/^name/i),
    ).toHaveValue("Bridge watch");
    await expect(page.getByRole("heading", { level: 2, name: "Bridge watch" })).toBeVisible();
  });

  test("typing Name incrementally keeps focus until blur", async ({ page }) => {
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

    await page.getByRole("button", { name: /edit beats/i }).click();
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible({ timeout: 15_000 });

    await addBeatFromMenu(page, "narration");
    await selectCanvasBeatAndOpenEditor(page, /narration beat 2/i);
    await expect(page.getByRole("region", { name: /beat editor/i })).toBeVisible({
      timeout: 15_000,
    });

    const attributesRegion = page.getByRole("complementary", { name: /^attributes$/i });
    const nameField = attributesRegion.getByLabel(/^name/i);
    await nameField.click();
    await nameField.fill("");
    await nameField.pressSequentially("Dock watch", { delay: 120 });

    await expect(nameField).toBeFocused();
    await expect(page.getByRole("heading", { level: 2, name: "Dock watch" })).toBeVisible();

    await nameField.blur();
    await expect(page).toHaveURL(/\/beats\/dock_watch(?:\/|$)/);
    const idField = attributesRegion.getByLabel(/^id/i);
    await expect(idField).toHaveValue("dock_watch");

    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    await saveResponse;
  });

  test("author edits beat ID in Attributes and save persists after reload", async ({ page }) => {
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

    await page.getByRole("button", { name: /edit beats/i }).click();
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible({ timeout: 15_000 });
    await openBeatEditorFromToolbar(page);

    const attributesRegion = page.getByRole("complementary", { name: /^attributes$/i });
    const idField = attributesRegion.getByLabel(/^id/i);
    await idField.fill("bridge_watch_beat");
    await idField.press("Enter");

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
    const savedDoc = savedBody.properties.document;
    const entryBeat = savedDoc.beats.find(
      (beat: { id: string }) => beat.id === savedDoc.entry.beatId,
    );
    expect(entryBeat?.id).toBe("bridge_watch_beat");

    await page.reload();
    await expect(page.getByRole("region", { name: /beat editor/i })).toBeVisible({
      timeout: 15_000,
    });

    await expect(attributesRegion.getByLabel(/^id/i)).toHaveValue("bridge_watch_beat");
  });
});