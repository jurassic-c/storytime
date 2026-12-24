import { expect, test } from "@playwright/test";

import {
  addBeatFromMenu,
  backToSceneGraphFromBeatEditor,
  connectBeatsOnCanvas,
  registerFreshAuthor,
  selectCanvasBeatAndOpenEditor,
} from "./auth-helpers";

test.describe("narration single edge auto advance", () => {
  test.describe.configure({ mode: "serial" });
  test("auto-lands on choice after a canvas edge when playtesting", async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1280, height: 720 });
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
    await page.getByRole("button", { name: /edit beats/i }).click();

    await selectCanvasBeatAndOpenEditor(page, /narration beat entry beat/i);
    await page
      .getByLabel("Narration text", { exact: true })
      .fill("The lanterns flicker over the harbor.");
    await backToSceneGraphFromBeatEditor(page);

    await addBeatFromMenu(page, "choice");
    await selectCanvasBeatAndOpenEditor(page, /choice beat/i);
    await page
      .getByLabel(/choice prompt/i)
      .fill("Which pier do you guard tonight?");
    await backToSceneGraphFromBeatEditor(page);
    await expect(page.getByTestId("beat-canvas-pane")).toBeVisible();

    await connectBeatsOnCanvas(
      page,
      /narration beat entry beat/i,
      /choice beat/i,
    );

    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    await saveResponse;

    const playButton = page.getByRole("button", { name: /play story/i });
    await expect(playButton).toBeEnabled();

    const playFetch = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await playButton.click();
    await playFetch;

    const dialog = page.getByRole("dialog", { name: /story player/i });
    await expect(dialog.getByText(/which pier do you guard tonight/i)).toBeVisible();
  });

  test("warns in UI when two outgoing narration edges create ambiguous traversal", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1280, height: 720 });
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
    await page.getByRole("button", { name: /edit beats/i }).click();

    await addBeatFromMenu(page, "choice");
    await addBeatFromMenu(page, "narration");

    await connectBeatsOnCanvas(
      page,
      /narration beat entry beat/i,
      /choice beat/i,
    );
    await connectBeatsOnCanvas(
      page,
      /narration beat entry beat/i,
      /narration beat 3/i,
    );

    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    await saveResponse;

    const validationResponse = await page.request.get(
      `/api/stories/${storyId}/validation`,
    );
    expect(validationResponse.ok()).toBe(true);
    const validationBody = await validationResponse.json();
    const warnings = validationBody.properties.warnings as Array<{ code: string }>;
    expect(
      warnings.some((issue) => issue.code === "AMBIGUOUS_BEAT_TRAVERSAL"),
    ).toBe(true);

    await expect(page.getByRole("button", { name: /play story/i })).toBeEnabled();
    await expect(page.getByText(/play will stop with.*AMBIGUOUS_BEAT_TRAVERSAL/i)).toBeVisible();
  });
});