import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import {
  createStoryViaApi,
  putStoryDocument,
  satisfySetPlayReadyDocument,
} from "./helpers/seed-story";

test.describe("scene play-start presence per set", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("hub presence on non-active set persists across save, reload, and active set change", async ({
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
        sets?: Array<{ id: string; name: string }>;
        characters?: Array<{ id: string; name: string }>;
      };
    };

    const scene = doc.scenes[0]!;
    doc.libraries.sets = [
      { id: "diner_lobby", name: "Diner lobby" },
      { id: "booth_closeup", name: "Booth close-up" },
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
      alice: { booth_closeup: { present: true } },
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

    const boothRadio = beatGraphAfterReload.getByRole("radio", {
      name: /make booth close-up active/i,
    });
    await boothRadio.check();
    await expect(page.getByRole("status")).toContainText(/active set is now booth close-up/i);

    await page.getByRole("button", { name: /dismiss active set emphasis notice/i }).click();
    await expect(page.getByRole("status")).toHaveCount(0);

    await beatGraphAfterReload.getByLabel(/^set context$/i).selectOption("booth_closeup");
    await expect(
      beatGraphAfterReload.getByRole("checkbox", { name: /^present on set$/i }),
    ).toBeChecked();

    const emphasisSave = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    const afterActiveChange = await emphasisSave;
    const persistedScene = (await afterActiveChange.json()).properties.document.scenes.find(
      (item: { id: string }) => item.id === scene.id,
    );
    expect(persistedScene.activeSetId).toBe("booth_closeup");
    expect(persistedScene.characterSetPlayStart).toEqual({
      alice: { booth_closeup: { present: true } },
    });
  });
});