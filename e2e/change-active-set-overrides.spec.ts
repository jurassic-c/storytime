import { expect, test } from "@playwright/test";

import {
  openBeatEditorFromOutlineRow,
  registerFreshAuthor,
} from "./auth-helpers";
import {
  createStoryViaApi,
  openStoryWorkspace,
  putStoryDocument,
  satisfySetPlayReadyDocument,
} from "./helpers/seed-story";

test.describe("change active set overrides", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("author sets clear override; play auto-advances with no location on stage", async ({
    page,
  }) => {
    test.setTimeout(180_000);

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
        body?: {
          text?: string;
          showContinue?: boolean;
          setId?: string;
          characterLocationOverrides?: Record<string, string | null>;
        };
      }>;
      edges: { beat: Array<{ id: string; fromBeatId: string; toBeatId?: string }> };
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
    const idRoot = `story_${storyId.replace(/-/g, "_")}`;
    const cutBeatId = `${idRoot}_cut`;
    const afterCutBeatId = `${idRoot}_after_cut`;
    const edgeId = `${idRoot}_edge_entry_cut`;
    const edgeCutAfterId = `${idRoot}_edge_cut_after`;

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

    entryBeat.body = { text: "Opening — continue to cut.", showContinue: true };

    doc.beats.push(
      {
        id: cutBeatId,
        sceneId: scene.id,
        kind: "changeActiveSet",
        title: "Change active set beat",
        body: { setId: "booth_closeup" },
      },
      {
        id: afterCutBeatId,
        sceneId: scene.id,
        kind: "narration",
        title: "After cut",
        body: { text: "After the cut.", showContinue: true },
      },
    );
    doc.edges.beat = [
      ...doc.edges.beat,
      { id: edgeId, fromBeatId: entryBeat.id, toBeatId: cutBeatId },
      { id: edgeCutAfterId, fromBeatId: cutBeatId, toBeatId: afterCutBeatId },
    ];

    await putStoryDocument(page, storyId, title, doc);

    await page.goto(`/stories/${storyId}/scenes/${scene.id}/beats`);
    await page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );

    await openBeatEditorFromOutlineRow(page, "Change active set beat");
    await page.getByLabel("Location override", { exact: true }).selectOption("Clear location");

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
    const savedCut = (savedBody.properties.document as typeof doc).beats.find(
      (beat) => beat.kind === "changeActiveSet",
    );
    expect(savedCut?.body).toMatchObject({
      setId: "booth_closeup",
      characterLocationOverrides: { alice: null },
    });

    await openStoryWorkspace(page, storyId);

    const playButton = page.getByRole("button", { name: /play story/i });
    await expect(playButton).toBeEnabled({ timeout: 15_000 });
    await playButton.click();

    const dialog = page.getByRole("dialog", { name: /story player/i });
    await expect(dialog).toBeVisible();
    const onStage = dialog.getByLabel("On stage", { exact: true });
    await expect(onStage).toContainText(/Diner lobby/i);
    await expect(onStage).toContainText(/Counter stool/i);

    await dialog.getByRole("button", { name: /^continue$/i }).click();

    await expect(onStage).toContainText(/Booth close-up/i);
    await expect(onStage).toContainText(/Alice/i);
    await expect(onStage).not.toContainText(/Booth seat/i);
    await expect(dialog).toContainText(/after the cut/i);
  });
});