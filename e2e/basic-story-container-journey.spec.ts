import { expect, test } from "@playwright/test";

import {
  backToSceneGraphFromBeatEditor,
  registerFreshAuthor,
  selectCanvasBeatAndOpenEditor,
} from "./auth-helpers";

test.describe("basic story container journey", () => {
  test("scene fields, Edit beats, Open beat edit, back, and Save asserts PUT", async ({
    page,
  }) => {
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

    await expect(page.getByRole("region", { name: /story workspace/i })).toBeVisible();
    await page.getByLabel(/^name/i).fill("Container journey");

    await page.getByRole("button", { name: /edit beats/i }).click();
    await expect(page).toHaveURL(new RegExp(`/stories/${storyId}/scenes/.+/beats`));
    await expect(page.getByRole("region", { name: /scene workspace/i })).toBeVisible();

    await selectCanvasBeatAndOpenEditor(page, /narration beat entry beat/i);
    await expect(page).toHaveURL(
      new RegExp(`/stories/${storyId}/scenes/.+/beats/.+`),
    );
    await expect(page.getByRole("region", { name: /beat editor/i })).toBeVisible();
    await page
      .getByLabel("Narration text", { exact: true })
      .fill("Draft survives the round trip.");

    await backToSceneGraphFromBeatEditor(page);
    await expect(page).toHaveURL(new RegExp(`/stories/${storyId}/scenes/.+/beats$`));
    await expect(page.getByText(/draft survives the round trip/i)).toBeHidden();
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
    const beats = savedBody.properties.document.beats as Array<{
      body?: { text?: string };
    }>;
    expect(
      beats.some((beat) => beat.body?.text === "Draft survives the round trip."),
    ).toBe(true);
  });
});