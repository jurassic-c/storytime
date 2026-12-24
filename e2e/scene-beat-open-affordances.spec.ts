import { expect, test } from "@playwright/test";

import {
  backToSceneGraphFromBeatEditor,
  expectOutlineBeatCurrentOnSceneGraph,
  openBeatEditorByDoubleClickingCanvasBeat,
  openBeatEditorByDoubleClickingOutlineRow,
  openBeatEditorFromOutlineRow,
  registerFreshAuthor,
} from "./auth-helpers";

test.describe("scene beat open affordances", () => {
  test("outline Open and double-click enter beat editor like toolbar Open", async ({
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
    const storyId = (await created.json()).properties.id as string;

    await page.getByRole("button", { name: /^open$/i }).click();
    await page.getByRole("button", { name: /edit beats/i }).click();
    await expect(page).toHaveURL(
      new RegExp(`/stories/${storyId}/scenes/.+/beats$`),
    );
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible();
    await expect(page.getByTestId("beat-canvas-toolbar")).toBeVisible();
    const entryBeatNode = page
      .getByRole("button", { name: /narration beat entry beat/i })
      .first();
    await expect(entryBeatNode).toBeVisible({ timeout: 15_000 });

    await openBeatEditorFromOutlineRow(page, "Entry beat");
    await expect(page).toHaveURL(
      new RegExp(`/stories/${storyId}/scenes/.+/beats/.+`),
    );
    await backToSceneGraphFromBeatEditor(page);
    await expectOutlineBeatCurrentOnSceneGraph(page, "Entry beat");

    await openBeatEditorByDoubleClickingOutlineRow(page, "Entry beat");
    await backToSceneGraphFromBeatEditor(page);
    await expectOutlineBeatCurrentOnSceneGraph(page, "Entry beat");

    await openBeatEditorByDoubleClickingCanvasBeat(
      page,
      /narration beat entry beat/i,
    );
    await expect(page.getByLabel("Narration text", { exact: true })).toBeVisible();
    await backToSceneGraphFromBeatEditor(page);
    await expectOutlineBeatCurrentOnSceneGraph(page, "Entry beat");
  });
});