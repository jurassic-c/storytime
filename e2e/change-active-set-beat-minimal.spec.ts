import { expect, test } from "@playwright/test";

import {
  addBeatFromMenu,
  openBeatEditorFromOutlineRow,
  registerFreshAuthor,
  selectCanvasBeatAndOpenEditor,
} from "./auth-helpers";
import {
  createStoryViaApi,
  openStoryWorkspace,
  putStoryDocument,
  satisfySetPlayReadyDocument,
} from "./helpers/seed-story";

async function seedChangeActiveSetMinimalDoc(page: import("@playwright/test").Page) {
  await registerFreshAuthor(page);
  const { storyId, title, document } = await createStoryViaApi(page);
  const doc = satisfySetPlayReadyDocument(document) as {
    id: string;
    scenes: Array<{
      id: string;
      entryBeatId: string;
      attachedSetIds?: string[];
      activeSetId?: string;
      attachedCharacterIds?: string[];
      characterSetPlayStart?: Record<
        string,
        Record<string, { present: boolean; locationId?: string }>
      >;
    }>;
    beats: Array<{
      id: string;
      sceneId: string;
      kind: string;
      body?: { text?: string; showContinue?: boolean; setId?: string };
    }>;
    edges: { beat: Array<{ id: string; fromBeatId: string; toBeatId?: string }> };
    libraries: {
      sets?: Array<{ id: string; name: string; locations?: Array<{ id: string; name: string }> }>;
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
  scene.characterSetPlayStart = {
    alice: {
      diner_lobby: { present: true, locationId: "counter_stool" },
      booth_closeup: { present: true, locationId: "booth_seat" },
    },
  };

  entryBeat.body = { text: "Lobby opening — tap Continue to cut.", showContinue: true };

  await putStoryDocument(page, storyId, title, doc);

  return { storyId, title, doc, scene, entryBeat };
}

test.describe("change active set beat minimal", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("author adds cut beat and play switches active set without enter events", async ({
    page,
  }) => {
    test.setTimeout(180_000);

    const { storyId, title, doc, scene, entryBeat } = await seedChangeActiveSetMinimalDoc(page);

    await page.goto(`/stories/${storyId}/scenes/${scene.id}/beats`);
    await page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );

    await addBeatFromMenu(page, "changeActiveSet");
    await openBeatEditorFromOutlineRow(page, "Change active set beat");
    await expect(page.getByLabel(/set to activate/i)).toBeVisible();
    await page.getByLabel(/set to activate/i).selectOption("booth_closeup");
    await expect(page.getByText(/silent camera cut/i)).toBeVisible();

    const saveButton = page.getByRole("button", { name: /^save$/i });
    await expect(saveButton).toBeEnabled({ timeout: 10_000 });
    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
      { timeout: 60_000 },
    );
    await saveButton.click();
    const saved = await saveResponse;
    const savedBody = await saved.json();
    const savedDoc = savedBody.properties.document as typeof doc;
    const savedCut = savedDoc.beats.find((beat) => beat.kind === "changeActiveSet");
    expect(savedCut?.body).toEqual({ setId: "booth_closeup" });

    const idRoot = `story_${storyId.replace(/-/g, "_")}`;
    const afterCutBeatId = `${idRoot}_after_cut`;
    savedDoc.beats.push({
      id: afterCutBeatId,
      sceneId: scene.id,
      kind: "narration",
      title: "After cut",
      body: { text: "After the camera cut.", showContinue: true },
    });

    const edgeId = `${idRoot}_edge_entry_cut`;
    const edgeCutAfterId = `${idRoot}_edge_cut_after`;
    savedDoc.edges.beat = [
      ...savedDoc.edges.beat.filter((edge) => edge.fromBeatId !== entryBeat.id),
      { id: edgeId, fromBeatId: entryBeat.id, toBeatId: savedCut!.id },
      { id: edgeCutAfterId, fromBeatId: savedCut!.id, toBeatId: afterCutBeatId },
    ];

    await putStoryDocument(page, storyId, title, savedDoc);

    await openStoryWorkspace(page, storyId);

    const playButton = page.getByRole("button", { name: /play story/i });
    await expect(playButton).toBeEnabled({ timeout: 15_000 });
    await playButton.click();

    const dialog = page.getByRole("dialog", { name: /story player/i });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(/lobby opening/i);

    const onStage = dialog.getByLabel("On stage", { exact: true });
    await expect(onStage).toContainText(/Diner lobby/i);
    await expect(onStage).toContainText(/Counter stool/i);

    await dialog.getByRole("button", { name: /^continue$/i }).click();

    await expect(onStage).toContainText(/Booth close-up/i);
    await expect(onStage).toContainText(/Booth seat/i);
    await expect(onStage).not.toContainText(/Counter stool/i);
    await expect(dialog).toContainText(/after the camera cut/i);
  });

  test("converted change active set editor shows Emitted and start positions at 1280px", async ({
    page,
  }) => {
    test.setTimeout(180_000);

    const { storyId, doc, scene } = await seedChangeActiveSetMinimalDoc(page);

    await page.goto(`/stories/${storyId}/scenes/${scene.id}/beats`);
    await page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );

    await addBeatFromMenu(page, "changeActiveSet");
    await openBeatEditorFromOutlineRow(page, "Change active set beat");
    await page.getByLabel(/set to activate/i).selectOption("booth_closeup");

    await expect(page.getByRole("heading", { name: /start positions on target set/i })).toBeVisible();
    await expect(page.getByText("Emitted by this beat")).toBeVisible();
    await expect(page.getByText("Beat enters")).toBeVisible();
    await expect(page.getByRole("complementary", { name: /^extras$/i })).toBeVisible();
  });
});

test.describe("change active set beat minimal stacked", () => {
  test.use({ viewport: { width: 375, height: 720 } });

  test("converted cut layout shows start positions and Emitted accordions", async ({ page }) => {
    test.setTimeout(180_000);

    const { storyId, scene } = await seedChangeActiveSetMinimalDoc(page);

    await page.goto(`/stories/${storyId}/scenes/${scene.id}/beats`);
    await page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );

    await addBeatFromMenu(page, "changeActiveSet");
    await selectCanvasBeatAndOpenEditor(page, /change active set beat/i);
    await page.getByLabel(/set to activate/i).selectOption("booth_closeup");

    await expect(page.getByRole("heading", { name: /start positions on target set/i })).toBeVisible();
    await expect(page.getByText("Emitted by this beat")).toBeVisible();
  });
});