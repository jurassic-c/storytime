import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import {
  createStoryViaApi,
  putStoryDocument,
  satisfySetPlayReadyDocument,
  withCompleteStamp,
} from "./helpers/seed-story";

function entityIdRoot(storyId: string): string {
  return `story_${storyId.replace(/-/g, "_")}`;
}

test.describe("event-driven effects Live Set apply validation", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("validation focuses follow-path listener and Remove apply effects clears the error", async ({
    page,
  }) => {
    test.setTimeout(120_000);

    await registerFreshAuthor(page);
    const { storyId, title, document: baseDocument } = await createStoryViaApi(page);
    const document = baseDocument as {
      entry: { sceneId: string; beatId: string };
      beats: Array<Record<string, unknown>>;
      scenes: Array<Record<string, unknown>>;
      libraries: Record<string, unknown>;
    };

    const root = entityIdRoot(storyId);
    const sceneId = document.entry.sceneId;
    const entryBeatId = document.entry.beatId;
    const setId = `${root}_stage`;
    const liveSetId = `${root}_live_hub`;
    const listenerId = `${root}_lst_apply`;

    document.scenes = document.scenes.map((scene) =>
      scene.id === sceneId
        ? {
            ...scene,
            attachedSetIds: [setId],
            attachedCharacterIds: ["alice"],
          }
        : scene,
    );
    document.libraries = {
      ...document.libraries,
      sets: [
        {
          id: setId,
          name: "Stage",
          locations: [{ id: "booth", name: "Booth" }],
        },
      ],
      characters: [{ id: "alice", name: "Alice" }],
    };

    const entryBeat = document.beats.find((beat) => beat.id === entryBeatId);
    if (entryBeat && typeof entryBeat.body === "object" && entryBeat.body) {
      entryBeat.body = { ...(entryBeat.body as object), showContinue: true };
    }

    document.beats.push({
      id: liveSetId,
      sceneId,
      kind: "liveSet",
      title: "Live Set hub",
      name: "Live Set hub",
      body: {
        listeners: [
          {
            id: listenerId,
            on: "beat.entered",
            when: { beatId: liveSetId },
            graph: {
              nodes: [
                { id: `${listenerId}_event`, type: "event" },
                {
                  id: `${listenerId}_apply`,
                  type: "applyEffects",
                  effects: [{ op: "setFlag", key: "legacy_apply", value: true }],
                },
              ],
              edges: [
                {
                  id: `${listenerId}_edge`,
                  source: `${listenerId}_event`,
                  target: `${listenerId}_apply`,
                },
              ],
            },
          },
        ],
      },
    });

    await putStoryDocument(
      page,
      storyId,
      title,
      withCompleteStamp(satisfySetPlayReadyDocument(document as Record<string, unknown>)),
    );

    await page.goto(`/stories/${storyId}/scenes/${sceneId}/beats/${liveSetId}`);
    await expect(page.getByRole("region", { name: /beat editor/i })).toBeVisible({
      timeout: 30_000,
    });

    const playButton = page.getByRole("button", { name: /play story/i });
    await expect(playButton).toBeDisabled();

    const validationDrawer = page.getByRole("region", { name: /^validation$/i });
    await expect(validationDrawer).toContainText(/1 error/i);
    await validationDrawer
      .getByRole("button", { name: /Error — .*cannot apply effects/i })
      .click();

    await expect(page.getByRole("button", { name: /remove apply effects/i })).toBeVisible();
    await page.getByRole("button", { name: /remove apply effects/i }).click();

    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    const validationResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}/validation`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    await saveResponse;
    await validationResponse;

    const validationAfter = await page.request.get(`/api/stories/${storyId}/validation`);
    const validationBody = await validationAfter.json();
    const errors = (validationBody.properties?.errors ?? []) as Array<{ code: string }>;
    expect(errors.some((issue) => issue.code === "APPLY_EFFECTS_ON_LIVE_SET")).toBe(false);
    await expect(playButton).toBeEnabled();
  });
});