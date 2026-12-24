import { expect, test } from "@playwright/test";

import {
  addBeatFromMenu,
  fillTimerDuration,
  registerFreshAuthor,
  selectCanvasBeatAndOpenEditor,
} from "./auth-helpers";

test.describe("basic story timer beat", () => {
  test("author saves timer beat with duration and sees no timer-attachment warning", async ({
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

    await page.getByRole("button", { name: /^open$/i }).click();
    await page.getByRole("button", { name: /edit beats/i }).click();

    await addBeatFromMenu(page, "timer");
    await selectCanvasBeatAndOpenEditor(page, /timer beat/i);
    await fillTimerDuration(page, 3);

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
    const errors = (validationBody.properties?.errors ??
      validationBody.errors ??
      []) as Array<{ code?: string }>;
    expect(errors).toEqual([]);

    await expect(
      page.getByText(/timer has no completion reaction on this beat/i),
    ).toHaveCount(0);

    await page.reload();
    await expect(
      page.getByText(/timer has no completion reaction on this beat/i),
    ).toHaveCount(0);
  });
});