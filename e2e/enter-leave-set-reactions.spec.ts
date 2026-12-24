import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import {
  createStoryViaApi,
  putStoryDocument,
  satisfySetPlayReadyDocument,
} from "./helpers/seed-story";

test.describe("enter and leave set move beat at play time", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("enter then leave move beat ends with BR-24 no outgoing path alert", async ({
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
    ];
    doc.libraries.characters = [
      { id: "alice", name: "Alice" },
      { id: "bob", name: "Bob" },
    ];
    scene.attachedSetIds = ["diner_lobby"];
    scene.activeSetId = "diner_lobby";
    scene.attachedCharacterIds = ["alice", "bob"];
    scene.characterSetPlayStart = {
      alice: { diner_lobby: { present: true } },
      bob: { diner_lobby: { present: false } },
    };

    entryBeat.kind = "moveCharacter";
    entryBeat.title = "Enter Bob, then leave him again.";
    entryBeat.body = {
      steps: [
        { op: "enterSet", characterId: "bob", setId: "diner_lobby" },
        { op: "leaveSet", characterId: "bob", setId: "diner_lobby" },
      ],
    };

    await putStoryDocument(page, storyId, title, doc);

    await page.goto(`/stories/${storyId}/scenes/${scene.id}/beats/${entryBeat.id}`);
    await page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await expect(page.getByRole("region", { name: /beat editor/i })).toBeVisible();
    await expect(
      page.getByRole("button", { name: /add step — enter set/i }),
    ).toBeVisible();

    const playButton = page.getByRole("button", { name: /play story/i });
    await expect(playButton).toBeEnabled({ timeout: 15_000 });

    const playFetch = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await playButton.click();
    await playFetch;

    const dialog = page.getByRole("dialog", { name: /story player/i });
    await expect(dialog).toBeVisible();

    const alert = dialog.getByRole("alert");
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/no outgoing path/i);
    await expect(dialog.getByLabel("Last known position")).toBeVisible();
  });
});