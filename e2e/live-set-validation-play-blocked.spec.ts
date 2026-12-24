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

async function seedPlayBlockedLiveSetStory(page: import("@playwright/test").Page) {
  await registerFreshAuthor(page);
  const { storyId, title, document: baseDocument } = await createStoryViaApi(page);
  const document = baseDocument as {
    entry: { sceneId: string };
    beats: Array<Record<string, unknown>>;
    edges: { beat: Array<Record<string, unknown>> };
    scenes: Array<Record<string, unknown>>;
    libraries: Record<string, unknown>;
  };

  const root = entityIdRoot(storyId);
  const sceneId = document.entry.sceneId;
  const setId = `${root}_bar_set`;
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
        name: "Bar",
        locations: [{ id: "booth_a", name: "Booth A" }],
      },
    ],
    characters: [{ id: "alice", name: "Alice" }],
  };

  const hubAId = `${root}_bar_floor`;
  const hubBId = `${root}_back_room`;
  const targetAId = `${root}_target_a`;
  const targetBId = `${root}_target_b`;
  const edgeBId = `${root}_edge_hub_b`;
  const danglingEdgeId = `${root}_edge_missing`;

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
            on: "characterEnteredSetLocation",
            when: { characterId: "alice", setId, locationId: "booth_a" },
            graph: listenerGraph(danglingEdgeId),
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
            on: "characterEnteredSetLocation",
            when: { characterId: "alice", setId, locationId: "booth_a" },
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
      body: { text: "Bar branch.", showContinue: true },
    },
    {
      id: targetBId,
      sceneId,
      kind: "narration",
      title: "After back room",
      body: { text: "Back branch.", showContinue: true },
    },
  );
  document.edges.beat.push(
    { id: edgeBId, fromBeatId: hubBId, toBeatId: targetBId, kind: "default" },
  );

  await putStoryDocument(
    page,
    storyId,
    title,
    withCompleteStamp(satisfySetPlayReadyDocument(document)),
  );
  return { storyId, sceneId, hubAId };
}

test.describe("live set validation play blocked", () => {
  for (const width of [375, 1280] as const) {
    test.describe(`${width}px`, () => {
      test.use({ viewport: { width, height: 720 } });

      test("play stays disabled with dangling follow path focus and multi-follow errors", async ({
        page,
      }) => {
        test.setTimeout(120_000);
        const { storyId, sceneId, hubAId } = await seedPlayBlockedLiveSetStory(page);
        await page.goto(`/stories/${storyId}/scenes/${sceneId}/beats/${hubAId}`);
        await expect(page.getByRole("region", { name: /beat editor/i })).toBeVisible({
          timeout: 30_000,
        });

        const playButton = page.getByRole("button", { name: /play story/i });
        await expect(playButton).toBeDisabled();

        const validationDrawer = page.getByRole("region", { name: /^validation$/i });
        await expect(validationDrawer).toContainText(/2 errors/i);
        await expect(
          validationDrawer.getByRole("button", {
            name: /no longer exists/i,
          }),
        ).toBeVisible();
        await expect(
          validationDrawer.getByRole("button", {
            name: /would both follow a path on character enters location/i,
          }),
        ).toBeVisible();

        await validationDrawer
          .getByRole("button", {
            name: /no longer exists/i,
          })
          .click();

        await expect(page.getByRole("alert")).toContainText(/no longer exists/i);
        await expect(page.locator("#listener-follow")).toHaveAttribute("aria-invalid", "true");
      });
    });
  }
});