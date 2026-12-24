import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import {
  createConvertedDialogDocument,
  createStoryViaApi,
  putStoryDocument,
} from "./helpers/seed-story";
import { PLAYTEST_EMPTY_DIALOG_BEAT_MESSAGE } from "./helpers/playtest-messages";

async function openPlayModal(
  page: import("@playwright/test").Page,
  storyId: string,
): Promise<import("@playwright/test").Locator> {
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
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe("dialog empty beat and line order play", () => {
  test.beforeEach(async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1280, height: 720 });

    const initialList = page.waitForResponse(
      (response) =>
        response.url().includes("/api/stories") &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await registerFreshAuthor(page);
    await initialList;
  });

  test("shows a runtime alert when play starts on an empty dialog beat", async ({ page }) => {
    const { storyId, title } = await createStoryViaApi(page);
    const document = createConvertedDialogDocument(storyId, { nodes: [] });
    await putStoryDocument(page, storyId, title, document);

    await page.goto(`/stories/${storyId}/scenes/${document.entry.sceneId}/beats`);
    await page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );

    const player = await openPlayModal(page, storyId);
    await expect(player.getByRole("alert")).toContainText(
      PLAYTEST_EMPTY_DIALOG_BEAT_MESSAGE,
    );
    await expect(player.getByRole("button", { name: /^play again$/i })).toBeVisible();
  });

  test("persists reordered and removed lines and plays them in editor order", async ({
    page,
  }) => {
    const { storyId, title } = await createStoryViaApi(page);
    const root = storyId;
    const document = createConvertedDialogDocument(storyId, {
      nodes: [
        { id: `${root}_line_a`, text: "Alpha line." },
        { id: `${root}_line_b`, text: "Bravo line." },
        { id: `${root}_line_c`, text: "Charlie line." },
      ],
    });
    await putStoryDocument(page, storyId, title, document);

    const sceneId = document.entry.sceneId;
    if (typeof sceneId !== "string") {
      throw new Error("seeded dialog document is missing entry.sceneId");
    }
    const dialogBeatId = document.entry.beatId;
    if (typeof dialogBeatId !== "string") {
      throw new Error("seeded dialog document is missing entry.beatId");
    }

    await page.goto(
      `/stories/${storyId}/scenes/${sceneId}/beats/${dialogBeatId}`,
    );
    await page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await expect(page.getByRole("region", { name: /beat editor/i })).toBeVisible();
    await expect(page.getByRole("list", { name: /dialog lines/i })).toBeVisible();

    await page.getByRole("button", { name: /^move line 3 up$/i }).click();
    await page.getByRole("button", { name: /^move line 2 up$/i }).click();
    await page.getByRole("button", { name: /^remove dialog line 3$/i }).click();

    const savePut = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    await savePut;

    const reloadResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await page.reload();
    await reloadResponse;

    const player = await openPlayModal(page, storyId);
    await expect(player.getByText("Charlie line.")).toBeVisible();
    await player.getByRole("button", { name: /^continue$/i }).click();
    await expect(player.getByText("Alpha line.")).toBeVisible();
  });
});