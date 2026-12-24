import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import {
  createStoryViaApi,
  putStoryDocument,
  satisfySetPlayReadyDocument,
} from "./helpers/seed-story";

test.describe("move character to location at play time", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("off-camera move after cut lands on held narration", async ({ page }) => {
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
        characterSetPlayStart?: Record<
          string,
          Record<string, { present: boolean; locationId?: string }>
        >;
      }>;
      beats: Array<{
        id: string;
        sceneId: string;
        kind: string;
        title?: string;
        body?: unknown;
      }>;
      edges: {
        beat: Array<{
          id: string;
          fromBeatId: string;
          toBeatId?: string;
        }>;
      };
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
    const moveBeatId = `${idRoot}_move_lobby`;
    const holdBeatId = `${idRoot}_move_hold`;
    const edgeEntryCut = `${idRoot}_edge_entry_cut`;
    const edgeCutMove = `${idRoot}_edge_cut_move`;
    const edgeMoveHold = `${idRoot}_edge_move_hold`;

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
    doc.libraries.characters = [
      { id: "alice", name: "Alice" },
      { id: "bob", name: "Bob" },
    ];
    scene.attachedSetIds = ["diner_lobby", "booth_closeup"];
    scene.activeSetId = "diner_lobby";
    scene.attachedCharacterIds = ["alice", "bob"];
    scene.characterSetPlayStart = {
      alice: { diner_lobby: { present: true } },
      bob: { diner_lobby: { present: false } },
    };

    entryBeat.body = { text: "Opening on the lobby.", showContinue: true };

    doc.beats.push(
      {
        id: cutBeatId,
        sceneId: scene.id,
        kind: "changeActiveSet",
        title: "Cut to booth",
        body: { setId: "booth_closeup" },
      },
      {
        id: moveBeatId,
        sceneId: scene.id,
        kind: "moveCharacter",
        title: "Seat Bob",
        body: {
          steps: [
            {
              op: "moveCharacterToLocation",
              characterId: "bob",
              setId: "diner_lobby",
              locationId: "counter_stool",
            },
          ],
        },
      },
      {
        id: holdBeatId,
        sceneId: scene.id,
        kind: "narration",
        title: "Off-camera move landed",
        body: {
          text: "Bob moves to the lobby stool off-camera.",
          showContinue: true,
        },
      },
    );

    doc.edges.beat = [
      ...doc.edges.beat,
      {
        id: edgeEntryCut,
        fromBeatId: entryBeat.id,
        toBeatId: cutBeatId,
      },
      {
        id: edgeCutMove,
        fromBeatId: cutBeatId,
        toBeatId: moveBeatId,
      },
      {
        id: edgeMoveHold,
        fromBeatId: moveBeatId,
        toBeatId: holdBeatId,
      },
    ];

    await putStoryDocument(page, storyId, title, doc);

    await page.goto(`/stories/${storyId}/scenes/${scene.id}/beats`);
    await page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );

    const playButton = page.getByRole("button", { name: /play story/i });
    await expect(playButton).toBeEnabled({ timeout: 15_000 });
    await playButton.click();

    const dialog = page.getByRole("dialog", { name: /story player/i });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(/opening on the lobby/i);

    await dialog.getByRole("button", { name: /^continue$/i }).click();

    await expect(dialog.getByText(/Bob moves to the lobby stool/i)).toBeVisible();
    await expect(dialog.getByRole("button", { name: /^continue$/i })).toBeVisible();
  });
});