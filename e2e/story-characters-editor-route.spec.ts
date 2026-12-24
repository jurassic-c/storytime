import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import { createStoryViaApi, putStoryDocument } from "./helpers/seed-story";

test.describe("story characters editor route", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("edit name from panel, auto-slug id, cascade rename, and context back links", async ({
    page,
  }) => {
    test.setTimeout(120_000);

    await registerFreshAuthor(page);
    const { storyId, title, document } = await createStoryViaApi(page);
    const doc = document as {
      scenes: Array<{ id: string; entryBeatId: string }>;
      beats: Array<{ id: string; sceneId: string }>;
    };
    const sceneId = doc.scenes[0]!.id;
    const beatId = doc.beats[0]!.id;

    await putStoryDocument(page, storyId, title, {
      ...document,
      libraries: {
        ...(document as { libraries: Record<string, unknown> }).libraries,
        characters: [{ id: "alice", name: "Alice", identity: { idOverride: false } }],
      },
      scenes: doc.scenes.map((scene, index) =>
        index === 0 ? { ...scene, attachedCharacterIds: ["alice"] } : scene,
      ),
    } as typeof document);

    const storyLoad = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await page.goto(`/stories/${storyId}/scenes/${sceneId}/beats`);
    await storyLoad;

    const beatGraphColumn = page.getByRole("complementary", { name: /beat graph/i });
    await beatGraphColumn.getByRole("button", { name: /^edit alice$/i }).click();
    await expect(page).toHaveURL(new RegExp(`/characters/alice`));
    await expect(page.getByRole("region", { name: /character editor/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /back to scene graph/i })).toBeVisible();

    const nameField = page.getByLabel(/^name/i);
    await nameField.fill("Alicia");
    await expect(page).toHaveURL(new RegExp(`/characters/alicia`));
    await expect(page.getByRole("heading", { level: 2, name: /alicia/i })).toBeVisible({
      timeout: 5_000,
    });

    const idField = page.getByLabel(/^id/i);
    await expect(idField).toHaveValue("alicia");

    await page.getByRole("button", { name: /add character field/i }).click();
    await page.getByLabel(/^label/i).fill("Resolve");
    await page.getByLabel(/^machine name/i).fill("resolve");
    await page.getByRole("button", { name: /^add field$/i }).click();
    await page.getByLabel(/^resolve$/i).fill("7");

    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    await saveResponse;

    await page.getByRole("link", { name: /back to scene graph/i }).click();
    await expect(
      beatGraphColumn.getByRole("button", { name: /^edit alicia$/i }),
    ).toBeVisible();
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible();

    const beatEditorLoad = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await page.goto(`/stories/${storyId}/scenes/${sceneId}/beats/${beatId}`);
    await beatEditorLoad;

    await page.getByRole("button", { name: /^edit alicia$/i }).click();
    await expect(page.getByRole("link", { name: /back to beat/i })).toBeVisible();

    await page.getByRole("link", { name: /back to beat/i }).click();
    await expect(page).toHaveURL(new RegExp(`/beats/${beatId}`));
  });
});