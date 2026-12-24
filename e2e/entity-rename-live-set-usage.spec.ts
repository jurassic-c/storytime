import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import {
  createStoryViaApi,
  putStoryDocument,
  satisfySetPlayReadyDocument,
  withCompleteStamp,
} from "./helpers/seed-story";

test.describe("entity rename live set usage (BR-28)", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("renaming a location rewrites move steps and Live Set filters; delete lists usages", async ({
    page,
  }) => {
    test.setTimeout(120_000);

    await registerFreshAuthor(page);
    const { storyId, title, document } = await createStoryViaApi(page);
    const doc = satisfySetPlayReadyDocument(document) as {
      scenes: Array<{ id: string; entryBeatId: string }>;
      beats: Array<{
        id: string;
        sceneId: string;
        kind: string;
        title?: string;
        body?: unknown;
      }>;
      edges: { beat: Array<{ id: string; fromBeatId: string; toBeatId: string }> };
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
    const entryBeatId = scene.entryBeatId;
    const idRoot = `story_${storyId.replace(/-/g, "_")}`;
    const moveBeatId = `${idRoot}_move`;
    const liveSetBeatId = `${idRoot}_live_set`;

    doc.libraries.sets = [
      {
        id: "harbor_pier",
        name: "Harbor pier",
        locations: [{ id: "pier_rail", name: "Pier rail" }],
      },
    ];
    doc.libraries.characters = [{ id: "alice", name: "Alice" }];

    doc.beats.push(
      {
        id: moveBeatId,
        sceneId: scene.id,
        kind: "moveCharacter",
        title: "Walk the rail",
        body: {
          steps: [
            {
              op: "moveCharacterToLocation",
              characterId: "alice",
              setId: "harbor_pier",
              locationId: "pier_rail",
            },
          ],
        },
      },
      {
        id: liveSetBeatId,
        sceneId: scene.id,
        kind: "liveSet",
        title: "Scene listeners",
        body: {
          listeners: [
            {
              id: "listener_loc",
              on: "characterEnteredSetLocation",
              when: { setId: "harbor_pier", locationId: "pier_rail" },
            },
          ],
        },
      },
    );
    doc.edges.beat.push({
      id: `${idRoot}_edge_entry_move`,
      fromBeatId: entryBeatId,
      toBeatId: moveBeatId,
    });

    await putStoryDocument(page, storyId, title, withCompleteStamp(doc));

    await page.goto(`/stories/${storyId}/scenes/${scene.id}/sets/harbor_pier/locations/pier_rail`);
    await page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );

    await page.getByRole("button", { name: /^delete location$/i }).click();
    const usageDialog = page.getByRole("alertdialog");
    await expect(usageDialog.getByText(/still uses this location \(2\)/i)).toBeVisible();
    await expect(usageDialog.getByText(/move beat step/i)).toBeVisible();
    await expect(usageDialog.getByText(/live set location listener/i)).toBeVisible();
    await usageDialog.getByRole("button", { name: /^cancel$/i }).click();

    await page.locator("#location-attr-id").fill("dock_rail");
    await page.locator("#location-attr-id").blur();
    await expect(page).toHaveURL(new RegExp(`/locations/dock_rail`), { timeout: 15_000 });

    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
      { timeout: 30_000 },
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    const saved = await saveResponse;
    const savedBody = (await saved.json()) as {
      properties?: {
        document?: {
          beats?: Array<{ kind: string; body?: unknown }>;
        };
      };
    };
    const beats = savedBody.properties?.document?.beats ?? [];
    const move = beats.find((beat) => beat.kind === "moveCharacter");
    const steps = (move?.body as { steps?: Array<{ locationId?: string }> })?.steps ?? [];
    expect(steps[0]?.locationId).toBe("dock_rail");

    const liveSet = beats.find((beat) => beat.kind === "liveSet");
    const listeners =
      (liveSet?.body as { listeners?: Array<{ when?: { locationId?: string } }> })?.listeners ??
      [];
    expect(listeners[0]?.when?.locationId).toBe("dock_rail");
  });
});