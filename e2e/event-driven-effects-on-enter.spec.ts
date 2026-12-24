import { expect, test } from "@playwright/test";

import { registerFreshAuthor, selectCanvasBeatAndOpenEditor } from "./auth-helpers";
import {
  createStoryViaApi,
  openStoryWorkspace,
  putStoryDocument,
  satisfySetPlayReadyDocument,
  withCompleteStamp,
} from "./helpers/seed-story";

function entityIdRoot(storyId: string): string {
  return `story_${storyId.replace(/-/g, "_")}`;
}

test.describe("event-driven effects when entered", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("author increments a scene attribute on When entered and play proves gated narration", async ({
    page,
  }) => {
    test.setTimeout(180_000);

    await registerFreshAuthor(page);
    const { storyId, title, document: baseDocument } = await createStoryViaApi(page);
    const document = baseDocument as {
      entry: { actId: string; sceneId: string; beatId: string };
      beats: Array<Record<string, unknown>>;
      edges: { beat: Array<Record<string, unknown>> };
      scenes: Array<Record<string, unknown>>;
      entityAttributeDefinitions: Record<string, unknown>;
    };

    const root = entityIdRoot(storyId);
    const entryBeatId = document.entry.beatId;
    const sceneId = document.entry.sceneId;
    const choiceId = `${root}_choice_gate`;
    const edgeEntryChoice = `${root}_edge_entry_choice`;
    const edgeYesId = `${root}_edge_yes`;
    const edgeNoId = `${root}_edge_no`;
    const targetId = `${root}_beat_confirmed`;
    const attrMachineName = "visit_count";

    const entryBeat = document.beats.find((beat) => beat.id === entryBeatId);
    if (entryBeat && typeof entryBeat.body === "object" && entryBeat.body) {
      entryBeat.body = { ...(entryBeat.body as object), showContinue: true };
    }

    document.entityAttributeDefinitions = {
      story: [],
      act: [],
      scene: [
        { machineName: attrMachineName, label: "Visit count", valueType: "integer" },
      ],
      beat: [],
      character: [],
    };

    document.beats.push(
      {
        id: choiceId,
        sceneId,
        kind: "choice",
        title: "Gate check",
        name: "Gate check",
        body: { text: "Did the counter reach one?" },
      },
      {
        id: targetId,
        sceneId,
        kind: "narration",
        title: "Confirmed",
        name: "Confirmed",
        body: {
          text: "When entered increment raised the scene counter to one.",
          showContinue: true,
        },
      },
    );

    document.edges.beat.push(
      {
        id: edgeEntryChoice,
        fromBeatId: entryBeatId,
        toBeatId: choiceId,
      },
      {
        id: edgeYesId,
        fromBeatId: choiceId,
        toBeatId: targetId,
        kind: "choice",
        label: "Yes",
        gates: [
          {
            op: "eq",
            source: "attribute",
            key: `scenes.${sceneId}.${attrMachineName}`,
            value: 1,
          },
        ],
      },
      {
        id: edgeNoId,
        fromBeatId: choiceId,
        toBeatId: targetId,
        kind: "choice",
        label: "No",
        gates: [
          {
            op: "eq",
            source: "attribute",
            key: `scenes.${sceneId}.${attrMachineName}`,
            value: 0,
          },
        ],
      },
    );

    await putStoryDocument(
      page,
      storyId,
      title,
      withCompleteStamp(satisfySetPlayReadyDocument(document as Record<string, unknown>)),
    );

    await openStoryWorkspace(page, storyId);
    await page
      .getByRole("tree", { name: /outline/i })
      .getByRole("button", { name: /scene entry/i })
      .click();
    await page.getByRole("button", { name: /edit beats/i }).click();
    await selectCanvasBeatAndOpenEditor(page, /scene entry/i);

    const whenEnteredSummary = page.getByText(/^when entered$/i);
    await whenEnteredSummary.click();
    await page.getByRole("button", { name: /^add effect$/i }).click();

    await page.getByLabel(/^effect$/i).selectOption("increment");
    await page
      .getByLabel(/target \(numeric\)/i)
      .selectOption(`scene:${sceneId}:${attrMachineName}`);
    await page.getByLabel(/^by$/i).fill("1");

    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    const putBody = await (await saveResponse).json();
    expect(putBody).toHaveProperty("properties");
    expect(putBody).toHaveProperty("links");
    expect(putBody).toHaveProperty("actions");

    const latestStory = await page.request.get(`/api/stories/${storyId}`);
    const latestBody = await latestStory.json();
    const entry = (
      latestBody.properties.document.beats as Array<{
        id: string;
        onEnter?: unknown[];
      }>
    ).find((beat) => beat.id === entryBeatId);
    expect(entry?.onEnter).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          op: "increment",
          key: `scenes.${sceneId}.${attrMachineName}`,
          delta: 1,
        }),
      ]),
    );

    await openStoryWorkspace(page, storyId);
    await page
      .getByRole("tree", { name: /outline/i })
      .getByRole("button", { name: /scene entry/i })
      .click();
    await page.getByRole("button", { name: /edit beats/i }).click();
    await selectCanvasBeatAndOpenEditor(page, /scene entry/i);
    await expect(page.getByLabel(/target \(numeric\)/i)).toHaveValue(
      `scene:${sceneId}:${attrMachineName}`,
    );

    const playButton = page.getByRole("button", { name: /play story/i });
    await expect(playButton).toBeEnabled();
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
    await expect(dialog.getByRole("button", { name: /^continue$/i })).toBeVisible({
      timeout: 15_000,
    });
    await dialog.getByRole("button", { name: /^continue$/i }).click();

    await expect(dialog.getByText(/gate check/i)).toBeVisible({ timeout: 10_000 });
    const yesOption = dialog.getByRole("button", { name: /^yes$/i });
    const noOption = dialog.getByRole("button", { name: /^no$/i });
    await expect(yesOption).toBeVisible();
    await expect(yesOption).toBeEnabled();
    await expect(noOption).toHaveCount(0);
    await yesOption.click();
    await expect(
      dialog.getByText(/when entered increment raised the scene counter to one/i),
    ).toBeVisible({ timeout: 10_000 });
  });
});