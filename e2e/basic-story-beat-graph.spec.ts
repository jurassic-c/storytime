import { expect, test } from "@playwright/test";

import {
  addBeatFromMenu,
  backToSceneGraphFromBeatEditor,
  connectBeatsOnCanvas,
  openBeatEditorFromToolbar,
  registerFreshAuthor,
  returnToSceneBeatGraphAfterReload,
  selectCanvasBeatAndOpenEditor,
} from "./auth-helpers";

test.describe("basic story beat graph", () => {
  test.describe.configure({ mode: "serial" });
  test("author can author narration, choice, and labeled in-scene paths then reload", async ({
    page,
  }) => {
    test.setTimeout(90_000);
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

    await page.getByRole("button", { name: /edit beats/i }).click();
    await expect(page).toHaveURL(
      new RegExp(`/stories/${storyId}/scenes/.+/beats`),
    );
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible();

    await selectCanvasBeatAndOpenEditor(page, /narration beat entry beat/i);
    await page
      .getByLabel("Narration text", { exact: true })
      .fill("The bridge is watched tonight.");
    await backToSceneGraphFromBeatEditor(page);

    await addBeatFromMenu(page, "choice");
    await expect(page.getByText(/choice beat/i).first()).toBeVisible();

    await addBeatFromMenu(page, "narration");
    await addBeatFromMenu(page, "narration");

    await connectBeatsOnCanvas(
      page,
      /narration beat entry beat/i,
      /choice beat/i,
    );

    await selectCanvasBeatAndOpenEditor(page, /choice beat/i);
    await page.getByRole("button", { name: /add option/i }).click();
    await page.getByLabel(/option label/i).last().fill("A");
    await page
      .getByLabel(/^goes to$/i)
      .last()
      .selectOption({ label: "Narration beat 3" });

    await page.getByRole("button", { name: /add option/i }).click();
    await page.getByLabel(/option label/i).last().fill("B");
    await page
      .getByLabel(/^goes to$/i)
      .last()
      .selectOption({ label: "Narration beat 4" });

    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    const saved = await saveResponse;
    const savedBody = await saved.json();
    const document = savedBody.properties.document as {
      beats: Array<{ id: string; kind: string; body?: { text?: string } }>;
      edges: { beat: Array<{ fromBeatId?: string; toBeatId?: string; label?: string }> };
    };
    const entryBeatId = document.beats.find(
      (beat) => beat.kind === "narration" && beat.body?.text?.includes("bridge"),
    )?.id;
    const choiceBeatId = document.beats.find((beat) => beat.kind === "choice")?.id;
    expect(entryBeatId).toBeTruthy();
    expect(choiceBeatId).toBeTruthy();
    expect(
      document.edges.beat.some(
        (path) => path.fromBeatId === entryBeatId && path.toBeatId === choiceBeatId,
      ),
    ).toBe(true);
    expect(document.edges.beat.some((path) => path.label === "A")).toBe(true);
    expect(document.edges.beat.some((path) => path.label === "B")).toBe(true);

    await page.reload();
    const reloadStory = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await reloadStory;

    await returnToSceneBeatGraphAfterReload(page);
    await page
      .getByRole("tree", { name: /outline/i })
      .getByRole("button", { name: /entry beat/i })
      .click();
    await openBeatEditorFromToolbar(page);
    await expect(page.getByLabel("Narration text", { exact: true })).toHaveValue(
      "The bridge is watched tonight.",
    );
    await backToSceneGraphFromBeatEditor(page);
    await page
      .getByRole("tree", { name: /outline/i })
      .getByRole("button", { name: /^choice beat$/i })
      .click();
    await openBeatEditorFromToolbar(page);
    await expect(page.getByLabel(/option label/i).first()).toHaveValue("A");
    await expect(page.getByLabel(/option label/i).last()).toHaveValue("B");
  });
});