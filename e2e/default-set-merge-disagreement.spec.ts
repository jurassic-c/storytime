import { expect, test } from "@playwright/test";

import {
  openBeatEditorFromOutlineRow,
  registerFreshAuthor,
} from "./auth-helpers";
import {
  createStoryViaApi,
  putStoryDocument,
  satisfySetPlayReadyDocument,
} from "./helpers/seed-story";

test.describe("default set merge disagreement", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("merge beat shows branch copy, play blocked, save succeeds", async ({ page }) => {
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
        title?: string;
        body?: { text?: string; setId?: string };
      }>;
      edges: {
        beat: Array<{
          id: string;
          fromBeatId: string;
          toBeatId?: string;
        }>;
      };
      libraries: {
        sets?: Array<{ id: string; name: string }>;
      };
    };

    const scene = doc.scenes[0]!;
    const entryBeat = doc.beats.find((beat) => beat.id === scene.entryBeatId)!;
    const idRoot = `story_${storyId.replace(/-/g, "_")}`;
    const cutBoothId = `${idRoot}_cut_booth`;
    const cutLobbyId = `${idRoot}_cut_lobby`;
    const mergeBeatId = `${idRoot}_merge`;

    doc.libraries.sets = [
      { id: "diner_lobby", name: "Diner lobby" },
      { id: "booth_closeup", name: "Booth close-up" },
    ];
    scene.attachedSetIds = ["diner_lobby", "booth_closeup"];
    scene.activeSetId = "diner_lobby";
    entryBeat.body = { text: "Fork in the road." };

    doc.beats.push(
      {
        id: cutBoothId,
        sceneId: scene.id,
        kind: "changeActiveSet",
        title: "Cut to booth",
        body: { setId: "booth_closeup" },
      },
      {
        id: cutLobbyId,
        sceneId: scene.id,
        kind: "changeActiveSet",
        title: "Cut to lobby",
        body: { setId: "diner_lobby" },
      },
      {
        id: mergeBeatId,
        sceneId: scene.id,
        kind: "narration",
        title: "Paths join",
        body: { text: "Together again." },
      },
    );

    doc.edges.beat = [
      ...doc.edges.beat,
      { id: `${idRoot}_e_entry_booth`, fromBeatId: entryBeat.id, toBeatId: cutBoothId },
      { id: `${idRoot}_e_entry_lobby`, fromBeatId: entryBeat.id, toBeatId: cutLobbyId },
      { id: `${idRoot}_e_booth_merge`, fromBeatId: cutBoothId, toBeatId: mergeBeatId },
      { id: `${idRoot}_e_lobby_merge`, fromBeatId: cutLobbyId, toBeatId: mergeBeatId },
    ];

    await putStoryDocument(page, storyId, title, doc);

    await page.goto(`/stories/${storyId}/scenes/${scene.id}/beats`);
    await page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );

    await openBeatEditorFromOutlineRow(page, "Paths join");
    await expect(page.getByRole("button", { name: /play story/i })).toBeDisabled();
    await expect(page.getByRole("region", { name: /^validation$/i })).toContainText(
      /disagree on the default set/i,
    );

    const saveButton = page.getByRole("button", { name: /^save$/i });
    await expect(saveButton).toBeDisabled();

    await page
      .getByLabel("Narration text", { exact: true })
      .fill("Together again — saved draft edit.");

    await expect(saveButton).toBeEnabled({ timeout: 10_000 });

    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await saveButton.click();
    await saveResponse;

    await page.reload();
    await page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );

    await openBeatEditorFromOutlineRow(page, "Paths join");
    await expect(page.getByRole("region", { name: /^validation$/i })).toContainText(
      /disagree on the default set/i,
    );
    await expect(page.getByLabel("Narration text", { exact: true })).toHaveValue(
      "Together again — saved draft edit.",
    );
    await expect(page.getByRole("button", { name: /play story/i })).toBeDisabled();
  });
});