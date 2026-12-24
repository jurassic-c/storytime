import { expect, test } from "@playwright/test";

import { openStackedLiveSetFollowPathListeners, registerFreshAuthor } from "./auth-helpers";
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

function multiListenerFollowDocument(
  document: {
    entry: { actId: string; sceneId: string; beatId: string };
    beats: Array<Record<string, unknown>>;
    edges: { beat: Array<Record<string, unknown>> };
  },
  storyId: string,
  listenerOrder: ["first" | "second", "first" | "second"],
) {
  const root = entityIdRoot(storyId);
  const sceneId = document.entry.sceneId;
  const hubId = `${root}_live_hub`;
  const targetA = `${root}_target_a`;
  const targetB = `${root}_target_b`;
  const edgeA = `${root}_edge_a`;
  const edgeB = `${root}_edge_b`;

  const listenerConfigs = {
    first: {
      id: `${root}_listener_first`,
      edgeId: edgeA,
      title: "Target A",
      text: "Landed on path A.",
    },
    second: {
      id: `${root}_listener_second`,
      edgeId: edgeB,
      title: "Target B",
      text: "Landed on path B.",
    },
  } as const;

  const buildListener = (which: "first" | "second") => {
    const config = listenerConfigs[which];
    return {
      id: config.id,
      on: "beat.entered",
      when: { beatId: hubId },
      graph: {
        nodes: [
          { id: `${config.id}_event`, type: "event" },
          { id: `${config.id}_follow`, type: "followPath", edgeId: config.edgeId },
        ],
        edges: [
          {
            id: `${config.id}_edge_evt_follow`,
            source: `${config.id}_event`,
            target: `${config.id}_follow`,
          },
        ],
      },
    };
  };

  document.entry.beatId = hubId;
  document.beats.push(
    {
      id: hubId,
      sceneId,
      kind: "liveSet",
      title: "Live Set hub",
      name: "Live Set hub",
      body: {
        listeners: listenerOrder.map((which) => buildListener(which)),
      },
    },
    {
      id: targetA,
      sceneId,
      kind: "narration",
      title: listenerConfigs.first.title,
      name: listenerConfigs.first.title,
      body: { text: listenerConfigs.first.text, showContinue: true },
    },
    {
      id: targetB,
      sceneId,
      kind: "narration",
      title: listenerConfigs.second.title,
      name: listenerConfigs.second.title,
      body: { text: listenerConfigs.second.text, showContinue: true },
    },
  );
  document.edges.beat.push(
    { id: edgeA, fromBeatId: hubId, toBeatId: targetA, kind: "default" },
    { id: edgeB, fromBeatId: hubId, toBeatId: targetB, kind: "default" },
  );
}

async function openLiveSetBeatEditor(
  page: import("@playwright/test").Page,
  storyId: string,
  sceneId: string,
  hubId: string,
  viewportWidth: number,
) {
  await page.goto(`/stories/${storyId}/scenes/${sceneId}/beats/${hubId}`);
  await expect(page.getByRole("region", { name: /beat editor/i })).toBeVisible({
    timeout: 15_000,
  });
  if (viewportWidth < 1024) {
    await openStackedLiveSetFollowPathListeners(page);
  }
  await expect(
    page.getByRole("button", { name: /reorder listener 1:/i }),
  ).toBeVisible({ timeout: 15_000 });
}

async function playAndExpectLanding(page: import("@playwright/test").Page, text: string) {
  const playButton = page.getByRole("button", { name: /play story/i });
  await expect(playButton).toBeEnabled({ timeout: 15_000 });
  await playButton.click();
  const dialog = page.getByRole("dialog", { name: /story player/i });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(text)).toBeVisible({ timeout: 30_000 });
  await dialog.getByRole("button", { name: /^close$/i }).click();
  await expect(dialog).toBeHidden();
}

test.describe("live set multi-listener follow", () => {
  test.setTimeout(120_000);

  for (const viewport of [
    { width: 1280, height: 720, label: "1280px" },
    { width: 375, height: 812, label: "375px" },
  ] as const) {
    test.describe(viewport.label, () => {
      test.use({ viewport: { width: viewport.width, height: viewport.height } });

      test("reordering listeners in the UI changes which beat title play follows to", async ({
        page,
      }) => {
        await registerFreshAuthor(page);
        const { storyId, title, document: baseDocument } = await createStoryViaApi(page);
        const document = baseDocument as {
          entry: { actId: string; sceneId: string; beatId: string };
          beats: Array<Record<string, unknown>>;
          edges: { beat: Array<Record<string, unknown>> };
        };

        const hubId = `${entityIdRoot(storyId)}_live_hub`;
        const sceneId = document.entry.sceneId;
        multiListenerFollowDocument(document, storyId, ["first", "second"]);
        await putStoryDocument(
          page,
          storyId,
          title,
          withCompleteStamp(satisfySetPlayReadyDocument(document)),
        );
        await openStoryWorkspace(page, storyId);

        await playAndExpectLanding(page, "Landed on path B.");

        await openLiveSetBeatEditor(page, storyId, sceneId, hubId, viewport.width);
        const reorderSecond = page.getByRole("button", {
          name: /reorder listener 2:.*beat enters/i,
        });
        const reorderFirst = page.getByRole("button", {
          name: /reorder listener 1:.*beat enters/i,
        });
        await reorderSecond.dragTo(reorderFirst);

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
        await saveResponse;

        await playAndExpectLanding(page, "Landed on path A.");
      });
    });
  }
});