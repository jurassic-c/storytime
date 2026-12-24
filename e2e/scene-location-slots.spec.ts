import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import {
  createStoryViaApi,
  putStoryDocument,
  satisfySetPlayReadyDocument,
} from "./helpers/seed-story";

test.describe("scene play-start location slots", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("assigns location slot on non-active set and clears slot when presence off", async ({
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
    doc.libraries.sets = [
      {
        id: "diner_lobby",
        name: "Diner lobby",
        locations: [{ id: "counter_stool", name: "Counter stool" }],
      },
      {
        id: "booth_closeup",
        name: "Booth close-up",
        locations: [{ id: "booth_seat", name: "Booth seat" }],
      },
    ];
    doc.libraries.characters = [{ id: "alice", name: "Alice" }];
    scene.attachedSetIds = ["diner_lobby", "booth_closeup"];
    scene.activeSetId = "diner_lobby";
    scene.attachedCharacterIds = ["alice"];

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
    await beatGraphColumn.getByLabel(/^set context$/i).selectOption("booth_closeup");
    await beatGraphColumn.getByRole("checkbox", { name: /^present on set$/i }).check();
    await beatGraphColumn.getByLabel(/^location on this set$/i).selectOption("booth_seat");

    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    const saved = await saveResponse;
    const savedScene = (await saved.json()).properties.document.scenes.find(
      (item: { id: string }) => item.id === scene.id,
    );
    expect(savedScene.characterSetPlayStart).toEqual({
      alice: {
        booth_closeup: { present: true, locationId: "booth_seat" },
      },
    });
    expect(savedScene.activeSetId).toBe("diner_lobby");

    await page.reload();
    await page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );

    const beatGraphAfterReload = page.getByRole("complementary", { name: /beat graph/i });
    await beatGraphAfterReload.getByLabel(/^set context$/i).selectOption("booth_closeup");
    await expect(
      beatGraphAfterReload.getByRole("checkbox", { name: /^present on set$/i }),
    ).toBeChecked();
    await expect(beatGraphAfterReload.getByLabel(/^location on this set$/i)).toHaveValue(
      "booth_seat",
    );

    await beatGraphAfterReload.getByRole("checkbox", { name: /^present on set$/i }).uncheck();

    const clearSave = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    const cleared = await clearSave;
    const clearedScene = (await cleared.json()).properties.document.scenes.find(
      (item: { id: string }) => item.id === scene.id,
    );
    expect(clearedScene.characterSetPlayStart?.alice?.booth_closeup).toBeUndefined();
  });
});