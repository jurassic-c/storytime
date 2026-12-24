import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import {
  addSecondSceneWithoutSetAssignments,
  createStoryViaApi,
  putStoryDocument,
} from "./helpers/seed-story";

test.describe("story sets scene panel", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("create set on scene saves, reloads, play blocked when another scene lacks sets", async ({
    page,
  }) => {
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
    const storyAfterOpen = await page.request.get(`/api/stories/${storyId}`);
    const openedBody = await storyAfterOpen.json();
    const gapDoc = addSecondSceneWithoutSetAssignments(
      openedBody.properties.document as Record<string, unknown>,
    ) as {
      scenes: Array<{ attachedSetIds?: string[]; activeSetId?: string }>;
    };
    gapDoc.scenes[0]!.attachedSetIds = [];
    delete gapDoc.scenes[0]!.activeSetId;
    await putStoryDocument(page, storyId, openedBody.properties.title as string, gapDoc);
    const reloadGap = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await page.reload();
    await reloadGap;

    await page.getByRole("button", { name: /edit beats/i }).click();
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible();

    const beatGraphColumn = page.getByRole("complementary", { name: /beat graph/i });
    await beatGraphColumn.getByRole("button", { name: /^create set$/i }).click();
    const dialog = page.getByRole("dialog", { name: /^create set$/i });
    await dialog.getByLabel(/^name$/i).fill("Harbor pier");
    await dialog.getByRole("button", { name: /^create set$/i }).click();

    await expect(page).toHaveURL(new RegExp(`/sets/harbor_pier`));
    await expect(page.getByRole("region", { name: /set editor/i })).toBeVisible();
    await expect(page.getByLabel(/^name/i)).toBeFocused();

    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    const saved = await saveResponse;
    const savedBody = await saved.json();
    const savedScene = savedBody.properties.document.scenes.find(
      (scene: { attachedSetIds?: string[] }) =>
        scene.attachedSetIds?.includes("harbor_pier"),
    );
    expect(savedScene?.activeSetId).toBe("harbor_pier");

    await page.getByRole("link", { name: /back to scene graph/i }).click();
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible();
    await expect(beatGraphColumn.getByText("harbor_pier")).toBeVisible();

    await page.reload();
    await page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible();
    const beatGraphAfterReload = page.getByRole("complementary", { name: /beat graph/i });
    await expect(beatGraphAfterReload.getByText("harbor_pier")).toBeVisible();

    const playButton = page.getByRole("button", { name: /play story/i });
    await expect(playButton).toBeDisabled();
  });

  test("attach existing set on another scene saves and reloads", async ({ page }) => {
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
        attachedSetIds?: string[];
        activeSetId?: string;
      }>;
      libraries: { sets?: Array<{ id: string; name: string; identity?: { idOverride: boolean } }> };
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
    doc.libraries.sets = [{ id: "harbor_pier", name: "Harbor pier", identity: { idOverride: false } }];
    sceneOne.attachedSetIds = ["harbor_pier"];
    sceneOne.activeSetId = "harbor_pier";
    doc.scenes.push({
      id: sceneTwoId,
      name: "Scene 2",
      title: "Scene 2",
      entryBeatId: sceneTwoBeatId,
      attachedSetIds: [],
    });
    doc.beats.push({
      id: sceneTwoBeatId,
      sceneId: sceneTwoId,
      kind: "narration",
      name: "Scene 2 entry",
      title: "Scene 2 entry",
      body: { text: "" },
    } as (typeof doc.beats)[number]);
    doc.edges.sceneBeat.push({
      id: `${idRoot}_edge_scene_2_beat`,
      fromSceneId: sceneTwoId,
      toBeatId: sceneTwoBeatId,
    } as (typeof doc.edges.sceneBeat)[number]);
    const actScene = (doc.edges as { actScene?: Array<Record<string, string>> }).actScene ?? [];
    if (actId && !actScene.some((edge) => edge.toSceneId === sceneTwoId)) {
      actScene.push({
        id: `${idRoot}_edge_act_s2`,
        fromActId: actId,
        toSceneId: sceneTwoId,
      });
      (doc.edges as { actScene: typeof actScene }).actScene = actScene;
    }

    await putStoryDocument(page, storyId, title, doc);

    const getStory = await page.request.get(`/api/stories/${storyId}`);
    expect(getStory.ok()).toBe(true);
    const persistedScenes = (await getStory.json()).properties.document.scenes as Array<{
      id: string;
    }>;
    expect(persistedScenes.length).toBeGreaterThanOrEqual(2);
    const persistedSceneTwoId = persistedScenes.find((scene) => scene.id.endsWith("_scene_2"))?.id
      ?? persistedScenes[1]!.id;

    const storyLoad = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await page.goto(`/stories/${storyId}/scenes/${persistedSceneTwoId}/beats`);
    await storyLoad;
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible();

    const beatGraphColumn = page.getByRole("complementary", { name: /beat graph/i });
    await expect(beatGraphColumn.getByText(/no sets on this scene yet/i)).toBeVisible();
    await beatGraphColumn.getByRole("button", { name: /attach existing set/i }).click();

    const attachDialog = page.getByRole("dialog", { name: /attach set to this scene/i });
    await attachDialog.locator('[role="listbox"] [role="option"]').first().click();
    await attachDialog.getByRole("button", { name: /^attach set$/i }).click();

    await expect(beatGraphColumn.getByText("harbor_pier")).toBeVisible();
    await expect(beatGraphColumn.getByText(/^active$/i)).toBeVisible();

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
      attachedSetIds?: string[];
      activeSetId?: string;
    }>;
    const savedSceneTwo = savedScenes.find((scene) => scene.id === persistedSceneTwoId);
    expect(savedSceneTwo).toBeTruthy();
    expect(savedSceneTwo!.attachedSetIds).toEqual(["harbor_pier"]);
    expect(savedSceneTwo!.activeSetId).toBe("harbor_pier");

    await page.reload();
    await page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    const beatGraphAfterReload = page.getByRole("complementary", { name: /beat graph/i });
    await expect(beatGraphAfterReload.getByText("harbor_pier")).toBeVisible();
  });

  test("change active set and detach promotes remaining set", async ({ page }) => {
    test.setTimeout(120_000);

    await registerFreshAuthor(page);

    const { storyId, title, document } = await createStoryViaApi(page);
    const doc = document as {
      scenes: Array<{
        id: string;
        name?: string;
        title?: string;
        entryBeatId: string;
        attachedSetIds?: string[];
        activeSetId?: string;
      }>;
      libraries: {
        sets?: Array<{ id: string; name: string; identity?: { idOverride: boolean } }>;
      };
    };

    const scene = doc.scenes[0]!;
    doc.libraries.sets = [
      { id: "harbor_pier", name: "Harbor pier", identity: { idOverride: false } },
      { id: "foggy_warehouse", name: "Foggy warehouse", identity: { idOverride: false } },
    ];
    scene.attachedSetIds = ["harbor_pier", "foggy_warehouse"];
    scene.activeSetId = "harbor_pier";

    await putStoryDocument(page, storyId, title, doc);

    const storyLoad = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await page.goto(`/stories/${storyId}/scenes/${scene.id}/beats`);
    await storyLoad;
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible();

    const beatGraphColumn = page.getByRole("complementary", { name: /beat graph/i });
    await beatGraphColumn
      .getByRole("radio", { name: /make foggy warehouse active/i })
      .click();

    const saveActive = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    const savedActive = await saveActive;
    const savedScenesActive = (await savedActive.json()).properties.document.scenes as Array<{
      id: string;
      activeSetId?: string;
    }>;
    expect(savedScenesActive.find((s) => s.id === scene.id)?.activeSetId).toBe("foggy_warehouse");

    await beatGraphColumn
      .getByRole("button", { name: /detach foggy warehouse from this scene/i })
      .click();

    const saveDetach = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    const savedDetach = await saveDetach;
    const savedScene = (await savedDetach.json()).properties.document.scenes.find(
      (s: { id: string; attachedSetIds?: string[]; activeSetId?: string }) => s.id === scene.id,
    );
    expect(savedScene?.attachedSetIds).toEqual(["harbor_pier"]);
    expect(savedScene?.activeSetId).toBe("harbor_pier");

    await page.reload();
    await page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    const afterReload = page.getByRole("complementary", { name: /beat graph/i });
    await expect(
      afterReload.getByRole("radio", { name: /active set: harbor pier/i }),
    ).toBeChecked();
    await expect(afterReload.getByText("foggy_warehouse")).not.toBeVisible();
  });
});