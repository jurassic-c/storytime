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

function listenerGraph(edgeId: string) {
  return {
    nodes: [
      { id: "n_evt", type: "event" },
      { id: "n_fp", type: "followPath", edgeId },
    ],
    edges: [{ id: "e1", source: "n_evt", target: "n_fp" }],
  };
}

async function seedMultiFollowConflictStory(page: import("@playwright/test").Page) {
  await registerFreshAuthor(page);
  const { storyId, title, document: baseDocument } = await createStoryViaApi(page);
  const document = baseDocument as {
    entry: { beatId: string; sceneId: string };
    beats: Array<Record<string, unknown>>;
    edges: { beat: Array<Record<string, unknown>> };
  };

  const root = entityIdRoot(storyId);
  const entryBeatId = document.entry.beatId;
  const sceneId = document.entry.sceneId;
  const hubAId = `${root}_hub_a`;
  const hubBId = `${root}_hub_b`;
  const targetAId = `${root}_target_a`;
  const targetBId = `${root}_target_b`;
  const edgeAId = `${root}_edge_hub_a`;
  const edgeBId = `${root}_edge_hub_b`;

  document.beats.push(
    {
      id: hubAId,
      sceneId,
      kind: "liveSet",
      title: "Bar floor",
      name: "Bar floor",
      body: {
        listeners: [
          {
            id: `${root}_listener_a`,
            on: "beat.entered",
            when: { beatId: entryBeatId },
            graph: listenerGraph(edgeAId),
          },
        ],
      },
    },
    {
      id: hubBId,
      sceneId,
      kind: "liveSet",
      title: "Back room",
      name: "Back room",
      body: {
        listeners: [
          {
            id: `${root}_listener_b`,
            on: "beat.entered",
            when: { beatId: entryBeatId },
            graph: listenerGraph(edgeBId),
          },
        ],
      },
    },
    {
      id: targetAId,
      sceneId,
      kind: "narration",
      title: "After bar floor",
      name: "After bar floor",
      body: { text: "Bar branch.", showContinue: true },
    },
    {
      id: targetBId,
      sceneId,
      kind: "narration",
      title: "After back room",
      name: "After back room",
      body: { text: "Back branch.", showContinue: true },
    },
  );
  document.edges.beat.push(
    { id: edgeAId, fromBeatId: hubAId, toBeatId: targetAId, kind: "default" },
    { id: edgeBId, fromBeatId: hubBId, toBeatId: targetBId, kind: "default" },
  );

  await putStoryDocument(
    page,
    storyId,
    title,
    withCompleteStamp(satisfySetPlayReadyDocument(document)),
  );
  return { storyId, sceneId };
}

test.describe("live set multi-follow conflict", () => {
  for (const width of [375, 1280] as const) {
    test.describe(`${width}px`, () => {
      test.use({ viewport: { width, height: 720 } });

      test("play shows an alert naming both Live Sets with Close only", async ({ page }) => {
        test.setTimeout(120_000);
        const { storyId, sceneId } = await seedMultiFollowConflictStory(page);
        await page.goto(`/stories/${storyId}/scenes/${sceneId}/beats`);
        await page.waitForResponse(
          (response) =>
            response.url().includes(`/api/stories/${storyId}`) &&
            response.request().method() === "GET" &&
            response.ok(),
        );

        const playButton = page.getByRole("button", { name: /play story/i });
        await expect(playButton).toBeDisabled();
        const validationDrawer = page.getByRole("region", { name: /^validation$/i });
        await expect(validationDrawer).toContainText(/would both follow a path on beat enters/i);
      });
    });
  }
});