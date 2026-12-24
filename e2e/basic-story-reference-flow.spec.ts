import { expect, test } from "@playwright/test";

import {
  addBeatFromMenu,
  backToSceneGraphFromBeatEditor,
  connectBeatsOnCanvas,
  fillTimerDuration,
  openBeatEditorFromToolbar,
  registerFreshAuthor,
  selectCanvasBeatAndOpenEditor,
} from "./auth-helpers";
import { putStoryDocument, satisfySetPlayReadyDocument } from "./helpers/seed-story";

test.describe("basic story reference flow", () => {
  test("author can build reference topology, save title, and reload with API parity", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1280, height: 720 });

    const initialList = page.waitForResponse(
      (response) =>
        response.url().includes("/api/stories") &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await registerFreshAuthor(page);
    await initialList;

    await expect(
      page.getByText(/you don’t have any stories yet/i),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /play story/i })).toHaveCount(0);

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

    const addSceneButton = page.getByTestId("add-scene");
    await addSceneButton.scrollIntoViewIfNeeded();
    await addSceneButton.click();
    await addSceneButton.click();
    await expect(page.getByRole("tree", { name: /outline/i })).toContainText(
      "Scene 3",
    );

    await page.getByRole("button", { name: /story settings/i }).click();
    await page.getByLabel(/^name/i).fill("Reference Crossing");
    await page.getByRole("button", { name: /^close$/i }).click();

    const scenesSaveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    await scenesSaveResponse;

    await page
      .getByRole("tree", { name: /outline/i })
      .getByRole("button", { name: /scene entry/i })
      .click();
    await page.getByRole("button", { name: /edit beats/i }).click();
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible();

    await selectCanvasBeatAndOpenEditor(page, /narration beat entry beat/i);
    await page
      .getByLabel("Narration text", { exact: true })
      .fill("The bridge is watched tonight.");

    await backToSceneGraphFromBeatEditor(page);
    await addBeatFromMenu(page, "timer");
    await selectCanvasBeatAndOpenEditor(page, /timer beat/i);
    await fillTimerDuration(page, 3);
    await page.getByRole("link", { name: /back to scene graph/i }).click();

    await addBeatFromMenu(page, "choice");
    await expect(page.getByText(/choice beat/i).first()).toBeVisible();

    await connectBeatsOnCanvas(page, /narration beat entry beat/i, /timer beat/i);
    await connectBeatsOnCanvas(page, /timer beat/i, /choice beat/i);
    await selectCanvasBeatAndOpenEditor(page, /choice beat/i);
    await expect(page.getByRole("button", { name: /add option/i })).toBeVisible({
      timeout: 15_000,
    });

    await page.getByRole("button", { name: /add option/i }).click();
    await page.getByLabel(/option label/i).last().fill("A");
    await page
      .getByLabel(/^goes to$/i)
      .last()
      .selectOption({ label: "Entry beat — Scene 2 — Scene 2 entry" });

    await page.getByRole("button", { name: /add option/i }).click();
    await page.getByLabel(/option label/i).last().fill("B");
    await page
      .getByLabel(/^goes to$/i)
      .last()
      .selectOption({ label: "Entry beat — Scene 3 — Scene 3 entry" });

    const saveOkResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    await saveOkResponse;

    const latestStory = await page.request.get(`/api/stories/${storyId}`);
    const latestBody = await latestStory.json();
    await putStoryDocument(
      page,
      storyId,
      latestBody.properties.title as string,
      satisfySetPlayReadyDocument(latestBody.properties.document as Record<string, unknown>),
    );

    const validationResponse = await page.request.get(
      `/api/stories/${storyId}/validation`,
    );
    expect(validationResponse.ok()).toBe(true);
    const validationBody = await validationResponse.json();
    expect(validationBody.properties.errors ?? []).toHaveLength(0);

    const reloadAfterSets = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await page.reload();
    await reloadAfterSets;
    await expect(page.getByRole("region", { name: /beat editor/i })).toBeVisible({
      timeout: 15_000,
    });

    const playButton = page.getByRole("button", { name: /play story/i });
    await expect(playButton).toHaveCount(1);
    await expect(playButton).toBeEnabled();

    await page.getByRole("link", { name: /your stories/i }).click();
    await expect(page.getByText("Reference Crossing")).toBeVisible();

    const apiStoryResponse = await page.request.get(`/api/stories/${storyId}`);
    expect(apiStoryResponse.ok()).toBe(true);
    const apiStory = await apiStoryResponse.json();
    expect(apiStory.properties.title).toBe("Reference Crossing");
    expect(apiStory.properties.version).toBe("1.0.0");

    await page.getByRole("button", { name: /^open$/i }).click();
    await expect(page.getByRole("navigation", { name: /story location/i })).toContainText(
      "Reference Crossing",
    );

    await page.getByRole("button", { name: /edit beats/i }).click();
    // Story page outline also lists beat rows but ignores beat selection; wait for the
    // beat graph route so the click below lands on the beat workspace outline.
    await page.waitForURL(/\/scenes\/[^/]+\/beats$/);
    await expect(page.getByTestId("beat-canvas-toolbar")).toBeVisible();
    await page
      .getByRole("tree", { name: /outline/i })
      .getByRole("button", { name: /^choice beat$/i })
      .click();
    await openBeatEditorFromToolbar(page);
    await expect(page.getByLabel(/option label/i).first()).toHaveValue("A");
    await expect(page.getByLabel(/option label/i).nth(1)).toHaveValue("B");

    const apiAfterReopen = await page.request.get(`/api/stories/${storyId}`);
    const apiBody = await apiAfterReopen.json();
    const beatEdges = apiBody.properties.document.edges.beat as Array<{
      kind: string;
      label?: string;
      toBeatId?: string;
    }>;
    const crossSceneTargets = beatEdges.filter(
      (edge) => edge.kind === "choice" && (edge.label === "A" || edge.label === "B"),
    );
    expect(crossSceneTargets).toHaveLength(2);
    expect(crossSceneTargets.every((edge) => edge.toBeatId)).toBe(true);
  });
});