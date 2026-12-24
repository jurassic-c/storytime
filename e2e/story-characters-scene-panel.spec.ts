import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import {
  createStoryViaApi,
  putStoryDocument,
  satisfySetPlayReadyDocument,
} from "./helpers/seed-story";

test.describe("story characters scene panel", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("create character navigates to editor, saves, and reloads", async ({ page }) => {
    test.setTimeout(120_000);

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
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible();

    const beatGraphColumn = page.getByRole("complementary", { name: /beat graph/i });
    await beatGraphColumn.getByRole("button", { name: /^create character$/i }).click();
    const dialog = page.getByRole("dialog", { name: /^create character$/i });
    await dialog.getByLabel(/^name$/i).fill("Alice");
    await dialog.getByRole("button", { name: /^create character$/i }).click();

    await expect(page).toHaveURL(new RegExp(`/characters/alice`));
    await expect(page.getByRole("region", { name: /character editor/i })).toBeVisible();
    const nameField = page.getByLabel(/^name/i);
    await expect(nameField).toBeFocused();
    await expect(nameField).toHaveValue("Alice");

  const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    const saved = await saveResponse;
    const savedBody = await saved.json();
    const savedScene = savedBody.properties.document.scenes[0];
    expect(savedBody.properties.document.libraries.characters).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: "alice", name: "Alice" })]),
    );
    expect(savedScene.attachedCharacterIds).toEqual(["alice"]);

    await page.getByRole("link", { name: /back to scene graph/i }).click();
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible();
    await expect(
      beatGraphColumn.getByText("alice", { exact: true }),
    ).toBeVisible();

    await page.reload();
    await page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible();
    const beatGraphAfterReload = page.getByRole("complementary", { name: /beat graph/i });
    await expect(
      beatGraphAfterReload.getByText("alice", { exact: true }),
    ).toBeVisible();

    const validation = await page.request.get(`/api/stories/${storyId}/validation`);
    expect(validation.ok()).toBe(true);
    const validationBody = await validation.json();
    const errors = validationBody.properties.errors as Array<{ code: string }>;
    expect(
      errors.some((issue) => issue.code === "SCENE_NO_ATTACHED_CHARACTERS"),
    ).toBe(false);
    expect(errors.some((issue) => issue.code === "SCENE_UNKNOWN_CHARACTER_ID")).toBe(
      false,
    );

    await expect(page.getByRole("button", { name: /play story/i })).toBeEnabled();
  });

  test("attach on another scene and detach preserves library", async ({ page }) => {
    test.setTimeout(120_000);

    await registerFreshAuthor(page);

    const { storyId, title, document } = await createStoryViaApi(page);
    const doc = document as {
      acts?: Array<{ id: string }>;
      scenes: Array<{
        id: string;
        name?: string;
        title?: string;
        entryBeatId: string;
        attachedCharacterIds?: string[];
      }>;
      libraries: {
        characters?: Array<{ id: string; name: string; identity?: { idOverride: boolean } }>;
      };
      beats: Array<Record<string, unknown>>;
      edges: {
        sceneBeat: Array<Record<string, string>>;
        actScene?: Array<Record<string, string>>;
      };
    };

    const sceneOne = doc.scenes[0]!;
    const idRoot = sceneOne.id.replace(/_scene_1$/, "");
    const sceneTwoId = `${idRoot}_scene_2`;
    const sceneTwoBeatId = `${idRoot}_beat_2`;
    const actId = doc.acts?.[0]?.id;
    doc.libraries.characters = [
      { id: "alice", name: "Alice", identity: { idOverride: false } },
    ];
    sceneOne.attachedCharacterIds = ["alice"];
    doc.scenes.push({
      id: sceneTwoId,
      name: "Scene 2",
      title: "Scene 2",
      entryBeatId: sceneTwoBeatId,
      attachedCharacterIds: [],
    });
    doc.beats.push({
      id: sceneTwoBeatId,
      sceneId: sceneTwoId,
      kind: "narration",
      name: "Scene 2 entry",
      title: "Scene 2 entry",
      body: { text: "" },
    });
    doc.edges.sceneBeat.push({
      id: `${idRoot}_edge_scene_2_beat`,
      fromSceneId: sceneTwoId,
      toBeatId: sceneTwoBeatId,
    });
    const actScene = doc.edges.actScene ?? [];
    if (actId && !actScene.some((edge) => edge.toSceneId === sceneTwoId)) {
      actScene.push({
        id: `${idRoot}_edge_act_s2`,
        fromActId: actId,
        toSceneId: sceneTwoId,
      });
      doc.edges.actScene = actScene;
    }

    await putStoryDocument(page, storyId, title, doc);

    const getStory = await page.request.get(`/api/stories/${storyId}`);
    const persistedScenes = (await getStory.json()).properties.document.scenes as Array<{
      id: string;
    }>;
    const persistedSceneTwoId =
      persistedScenes.find((scene) => scene.id.endsWith("_scene_2"))?.id ??
      persistedScenes[1]!.id;

    const storyLoad = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await page.goto(`/stories/${storyId}/scenes/${persistedSceneTwoId}/beats`);
    await storyLoad;

    const beatGraphColumn = page.getByRole("complementary", { name: /beat graph/i });
    await beatGraphColumn.getByRole("button", { name: /attach existing character/i }).click();
    const attachDialog = page.getByRole("dialog", { name: /attach character to this scene/i });
    await attachDialog.locator('[role="listbox"] [role="option"]').first().click();
    await attachDialog.getByRole("button", { name: /^attach character$/i }).click();
    await expect(beatGraphColumn.getByText("alice", { exact: true })).toBeVisible();

    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    const saved = await saveResponse;
    const savedScenes = (await saved.json()).properties.document.scenes as Array<{
      id: string;
      attachedCharacterIds?: string[];
    }>;
    const savedSceneTwo = savedScenes.find((scene) => scene.id === persistedSceneTwoId);
    expect(savedSceneTwo?.attachedCharacterIds).toEqual(["alice"]);

    await beatGraphColumn
      .getByRole("button", { name: /detach alice from this scene/i })
      .click();

    const saveDetach = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    const savedDetach = await saveDetach;
    const afterDetach = (await savedDetach.json()).properties.document as {
      libraries: { characters?: unknown[] };
      scenes: Array<{ id: string; attachedCharacterIds?: string[] }>;
    };
    expect(afterDetach.libraries.characters).toHaveLength(1);
    expect(
      afterDetach.scenes.find((scene) => scene.id === persistedSceneTwoId)?.attachedCharacterIds,
    ).toEqual([]);
  });

  test("orphan attachment surfaces play-ready error after save", async ({ page }) => {
    test.setTimeout(120_000);

    await registerFreshAuthor(page);

    const { storyId, title, document } = await createStoryViaApi(page);
    const sceneOne = (document as { scenes: Array<{ id: string }> }).scenes[0]!;
    const seeded = satisfySetPlayReadyDocument({
      ...document,
      scenes: (document as { scenes: Array<Record<string, unknown>> }).scenes.map((scene) =>
        scene.id === sceneOne.id
          ? { ...scene, attachedCharacterIds: ["missing_hero"] }
          : scene,
      ),
    });

    await putStoryDocument(page, storyId, title, seeded);

    const validation = await page.request.get(`/api/stories/${storyId}/validation`);
    expect(validation.ok()).toBe(true);
    const validationBody = await validation.json();
    const errors = validationBody.properties.errors as Array<{ code: string }>;
    expect(errors.some((issue) => issue.code === "SCENE_UNKNOWN_CHARACTER_ID")).toBe(true);

    const storyLoad = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await page.goto(`/stories/${storyId}/scenes/${sceneOne.id}/beats`);
    await storyLoad;

    const beatGraphColumn = page.getByRole("complementary", { name: /beat graph/i });
    await expect(beatGraphColumn.getByText("missing_hero")).toBeVisible();
    await expect(beatGraphColumn.getByText(/missing from library/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /play story/i })).toBeDisabled();
  });
});