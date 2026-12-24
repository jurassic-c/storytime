import { expect, test } from "@playwright/test";

import {
  addBeatFromMenu,
  backToSceneGraphFromBeatEditor,
  connectBeatsOnCanvas,
  openBeatEditorFromOutlineRow,
  registerFreshAuthor,
} from "./auth-helpers";
import { createStoryViaApi, putStoryDocument, withCompleteStamp } from "./helpers/seed-story";

async function seedConvertedScene(page: import("@playwright/test").Page) {
  await registerFreshAuthor(page);
  const { storyId, title, document } = await createStoryViaApi(page);
  const doc = withCompleteStamp(document as Record<string, unknown>) as {
    id: string;
    entry: { actId: string; sceneId: string; beatId: string };
    scenes: Array<{ id: string; entryBeatId: string }>;
    beats: Array<{
      id: string;
      sceneId: string;
      kind: string;
      body?: { text?: string; showContinue?: boolean };
    }>;
  };
  const scene = doc.scenes[0]!;
  const entry = doc.beats.find((beat) => beat.id === scene.entryBeatId)!;
  entry.body = { text: "Opening.", showContinue: true };

  await putStoryDocument(page, storyId, title, doc);
  return { storyId, sceneId: scene.id };
}

test.describe("dialog lines author", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("author adds Dialog beat, writes lines, connects a plain exit, and persists on save", async ({
    page,
  }) => {
    test.setTimeout(180_000);

    const { storyId, sceneId } = await seedConvertedScene(page);

    await page.goto(`/stories/${storyId}/scenes/${sceneId}/beats`);
    await page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );

    await addBeatFromMenu(page, "dialog");
    await openBeatEditorFromOutlineRow(page, /dialog beat/i);

    await expect(page.getByText("Conversation")).toBeVisible();
    await page.getByRole("button", { name: /add dialog line/i }).click();
    await page.getByLabel(/dialog line 1 text/i).fill("You kept me waiting.");
    await page.getByRole("button", { name: /add dialog line/i }).click();
    await page.getByLabel(/dialog line 2 text/i).fill("The neon flickers across the bar.");

    await page.getByRole("link", { name: /back to scene graph/i }).click();

    await connectBeatsOnCanvas(page, /dialog beat/i, /narration beat/i);

    const savePut = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    const saveResponse = await savePut;
    const savedBody = (await saveResponse.json()).properties.document as {
      beats: Array<{
        id: string;
        kind: string;
        body?: { nodes?: Array<{ text: string }> };
      }>;
      edges: { beat: Array<{ kind?: string; fromBeatId: string }> };
    };
    const dialog = savedBody.beats.find((beat) => beat.kind === "dialog");
    expect(dialog?.body?.nodes?.map((node) => node.text)).toEqual([
      "You kept me waiting.",
      "The neon flickers across the bar.",
    ]);
    const exit = savedBody.edges.beat.find(
      (edge) =>
        edge.fromBeatId === dialog!.id && (edge.kind === "default" || edge.kind === undefined),
    );
    expect(exit).toBeTruthy();

    const reloadResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await page.reload();
    await reloadResponse;
    const reloadedBody = await (await page.request.get(`/api/stories/${storyId}`)).json();
    const reloadedDialog = (
      reloadedBody.properties.document as {
        beats: Array<{ kind: string; body?: { nodes?: Array<{ text: string }> } }>;
      }
    ).beats.find((beat) => beat.kind === "dialog");
    expect(reloadedDialog?.body?.nodes?.map((node) => node.text)).toEqual([
      "You kept me waiting.",
      "The neon flickers across the bar.",
    ]);

    const validationResponse = await page.request.get(`/api/stories/${storyId}/validation`);
    expect(validationResponse.ok()).toBe(true);
    const validationBody = await validationResponse.json();
    const errorCodes = (validationBody.properties.errors ?? []).map(
      (issue: { code?: string }) => issue.code,
    );
    expect(errorCodes).not.toContain("EMPTY_DIALOG_LINE_TEXT");
  });

  test("surfaces EMPTY_DIALOG_LINE_TEXT in validation when a dialog line is empty", async ({
    page,
  }) => {
    test.setTimeout(180_000);

    const { storyId, sceneId } = await seedConvertedScene(page);

    await page.goto(`/stories/${storyId}/scenes/${sceneId}/beats`);
    await page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );

    await addBeatFromMenu(page, "dialog");
    await openBeatEditorFromOutlineRow(page, /dialog beat/i);
    await page.getByRole("button", { name: /add dialog line/i }).click();
    await backToSceneGraphFromBeatEditor(page);

    const savePut = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    const validationFetch = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}/validation`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    await savePut;
    const validationResponse = await validationFetch;
    const validationBody = await validationResponse.json();
    const errors = validationBody.properties.errors ?? [];
    expect(errors.map((issue: { code?: string }) => issue.code)).toContain(
      "EMPTY_DIALOG_LINE_TEXT",
    );

    await expect(page.getByRole("region", { name: /validation/i })).toBeVisible();
    await expect(page.getByText(/dialog line text cannot be empty/i)).toBeVisible();
  });
});