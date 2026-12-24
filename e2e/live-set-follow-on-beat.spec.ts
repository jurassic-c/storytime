import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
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

test.describe("live set on-beat follow listener", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("play follows an outgoing path when the Live Set receives beat.entered", async ({
    page,
  }) => {
    test.setTimeout(120_000);

    await registerFreshAuthor(page);
    const { storyId, title, document: baseDocument } = await createStoryViaApi(page);
    const document = baseDocument as {
      entry: { actId: string; sceneId: string; beatId: string };
      beats: Array<Record<string, unknown>>;
      edges: { beat: Array<Record<string, unknown>> };
    };

    const root = entityIdRoot(storyId);
    const entryBeatId = document.entry.beatId;
    const sceneId = document.entry.sceneId;
    const liveSetId = `${root}_live_hub`;
    const targetId = `${root}_follow_target`;
    const edgeEntryHub = `${root}_edge_entry_hub`;
    const edgeHubTarget = `${root}_edge_hub_target`;
    const listenerId = `${root}_listener_1`;

    document.beats.push(
      {
        id: liveSetId,
        sceneId,
        kind: "liveSet",
        title: "Live Set beat",
        name: "Live Set beat",
        body: {
          listeners: [
            {
              id: listenerId,
              on: "beat.entered",
              when: { beatId: liveSetId },
              graph: {
                nodes: [
                  { id: `${listenerId}_event`, type: "event" },
                  { id: `${listenerId}_follow`, type: "followPath", edgeId: edgeHubTarget },
                ],
                edges: [
                  {
                    id: `${listenerId}_edge_evt_follow`,
                    source: `${listenerId}_event`,
                    target: `${listenerId}_follow`,
                  },
                ],
              },
            },
          ],
        },
      },
      {
        id: targetId,
        sceneId,
        kind: "narration",
        title: "Narration beat 3",
        name: "Narration beat 3",
        body: { text: "Listener landed here.", showContinue: true },
      },
    );
    document.edges.beat.push(
      { id: edgeEntryHub, fromBeatId: entryBeatId, toBeatId: liveSetId, kind: "default" },
      { id: edgeHubTarget, fromBeatId: liveSetId, toBeatId: targetId, kind: "default" },
    );

    await putStoryDocument(
      page,
      storyId,
      title,
      withCompleteStamp(satisfySetPlayReadyDocument(document)),
    );
    await openStoryWorkspace(page, storyId);

    const playButton = page.getByRole("button", { name: /play story/i });
    await expect(playButton).toBeEnabled();
    await playButton.click();
    const dialog = page.getByRole("dialog", { name: /story player/i });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Listener landed here.")).toBeVisible({
      timeout: 30_000,
    });
  });
});