import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import { createStoryViaApi, putStoryDocument } from "./helpers/seed-story";

test.describe("story sets editor route", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("create navigates to set editor with Name focused; edit and ID cascade on save", async ({
    page,
  }) => {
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
      libraries: { sets?: Array<{ id: string; name: string }> };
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

    const storyLoad = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await page.goto(`/stories/${storyId}/scenes/${sceneOne.id}/beats`);
    await storyLoad;

    const beatGraphColumn = page.getByRole("complementary", { name: /beat graph/i });
    await beatGraphColumn.getByRole("button", { name: /^create set$/i }).click();
    const dialog = page.getByRole("dialog", { name: /^create set$/i });
    await dialog.getByLabel(/^name$/i).fill("Harbor pier");
    await dialog.getByRole("button", { name: /^create set$/i }).click();

    await expect(page).toHaveURL(new RegExp(`/sets/harbor_pier`));
    await expect(page.getByRole("region", { name: /set editor/i })).toBeVisible();
    const nameField = page.getByLabel(/^name/i);
    await expect(nameField).toBeFocused();
    await expect(nameField).toHaveValue("Harbor pier");

    await nameField.fill("Dockside stage");

    const idField = page.getByLabel(/^id/i);
    await idField.click();
    await idField.fill("dockside_stage");
    await idField.press("Enter");

    await page.getByRole("link", { name: /back to scene graph/i }).click();
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible();
    await expect(beatGraphColumn.getByText("dockside_stage")).toBeVisible();

    const outline = page.getByRole("tree", { name: /outline/i });
    await outline.getByRole("button", { name: /^scene 2$/i }).click();
    await expect(page).toHaveURL(new RegExp(`/scenes/${sceneTwoId}/beats`));
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible();
    const sceneTwoColumn = page.getByRole("complementary", { name: /beat graph/i });
    await sceneTwoColumn.getByRole("button", { name: /attach existing set/i }).click();
    const attachDialog = page.getByRole("dialog", { name: /attach set to this scene/i });
    await attachDialog
      .locator('[role="listbox"] [role="option"]', { hasText: /dockside/i })
      .click();
    await attachDialog.getByRole("button", { name: /^attach set$/i }).click();
    await expect(sceneTwoColumn.getByText("dockside_stage")).toBeVisible();

    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    const saved = await saveResponse;
    const savedDoc = (await saved.json()).properties.document as {
      scenes: Array<{ id: string; attachedSetIds?: string[]; activeSetId?: string }>;
      libraries: { sets?: Array<{ id: string; name: string }> };
    };
    expect(savedDoc.libraries.sets?.map((set) => set.id)).toContain("dockside_stage");
    for (const scene of savedDoc.scenes) {
      if (scene.attachedSetIds?.includes("dockside_stage")) {
        expect(scene.attachedSetIds).not.toContain("harbor_pier");
      }
    }
  });

  test("double-click set row opens set editor route", async ({ page }) => {
    test.setTimeout(90_000);

    await registerFreshAuthor(page);
    const { storyId, title, document } = await createStoryViaApi(page);
    const doc = document as {
      scenes: Array<{
        id: string;
        attachedSetIds?: string[];
        activeSetId?: string;
      }>;
      libraries: { sets?: Array<{ id: string; name: string }> };
    };
    const scene = doc.scenes[0]!;
    doc.libraries.sets = [{ id: "harbor_pier", name: "Harbor pier" }];
    scene.attachedSetIds = ["harbor_pier"];
    scene.activeSetId = "harbor_pier";
    await putStoryDocument(page, storyId, title, doc);

    await page.goto(`/stories/${storyId}/scenes/${scene.id}/beats`);
    await page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );

    const beatGraphColumn = page.getByRole("complementary", { name: /beat graph/i });
    await beatGraphColumn
      .getByRole("list", { name: /sets attached to this scene/i })
      .getByText("Harbor pier")
      .dblclick();

    await expect(page).toHaveURL(new RegExp(`/sets/harbor_pier`));
    await expect(page.getByRole("region", { name: /set editor/i })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: /harbor pier/i })).toBeVisible();
  });
});