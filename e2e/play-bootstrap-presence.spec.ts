import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import {
  createStoryViaApi,
  putStoryDocument,
  satisfySetPlayReadyDocument,
} from "./helpers/seed-story";

test.describe("play bootstrap from authored play-start", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("story player shows on-stage cast without enter-set reactions firing", async ({
    page,
  }) => {
    test.setTimeout(120_000);

    await registerFreshAuthor(page);
    const { storyId, title, document } = await createStoryViaApi(page);
    const doc = satisfySetPlayReadyDocument(document) as {
      scenes: Array<{
        id: string;
        entryBeatId: string;
        attachedSetIds?: string[];
        activeSetId?: string;
        attachedCharacterIds?: string[];
      }>;
      beats: Array<{
        id: string;
        sceneId: string;
        kind: string;
        body?: { text?: string };
      }>;
      libraries: {
        sets?: Array<{
          id: string;
          name: string;
          locations?: Array<{ id: string; name: string }>;
        }>;
        characters?: Array<{ id: string; name: string }>;
      };
    };

    const scene = doc.scenes[0]!;
    const entryBeat = doc.beats.find((beat) => beat.id === scene.entryBeatId)!;

    doc.libraries.sets = [
      {
        id: "diner_lobby",
        name: "Diner lobby",
        locations: [{ id: "counter_stool", name: "Counter stool" }],
      },
    ];
    doc.libraries.characters = [{ id: "alice", name: "Alice" }];
    scene.attachedSetIds = ["diner_lobby"];
    scene.activeSetId = "diner_lobby";
    scene.attachedCharacterIds = ["alice"];

    entryBeat.body = {
      text: "Opening beat — bootstrap must stay silent.",
      showContinue: true,
    };

    await putStoryDocument(page, storyId, title, doc);

    await page.goto(`/stories/${storyId}/scenes/${scene.id}/beats`);
    await page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible();

    const beatGraphColumn = page.getByRole("complementary", { name: /beat graph/i });
    await beatGraphColumn.getByLabel(/^set context$/i).selectOption("diner_lobby");
    const aliceRow = beatGraphColumn.getByLabel("Alice", { exact: true });
    await aliceRow.getByLabel(/^present on set$/i).check();
    await aliceRow.getByLabel(/^location on this set$/i).selectOption("counter_stool");

    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    const saved = await saveResponse;
    const savedActions = ((await saved.json()).actions ?? []).map(
      (action: { name: string }) => action.name,
    );
    expect(savedActions).toContain("play");

    await page.reload();
    await page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );

    const playButton = page.getByRole("button", { name: /play story/i });
    await expect(playButton).toBeEnabled({ timeout: 15_000 });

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

    const onStage = dialog.getByLabel("On stage", { exact: true });
    await expect(onStage).toBeVisible();
    await expect(onStage).toContainText(/Diner lobby/i);
    await expect(onStage).toContainText(/Alice/);
    await expect(onStage).toContainText(/Counter stool/);
    await expect(
      dialog.getByText(/opening beat — bootstrap must stay silent/i),
    ).toBeVisible();
  });
});