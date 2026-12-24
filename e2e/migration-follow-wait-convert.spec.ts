import { expect, test, type Page } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import {
  createStoryViaApi,
  openStoryWorkspace,
  putStoryDocument,
  satisfySetPlayReadyDocument,
} from "./helpers/seed-story";

type StoryEnvelope = {
  properties: {
    title: string;
    document: {
      beats: Array<{ id: string; kind: string; title?: string }>;
      authoringMeta?: {
        liveSetBeatsMigration?: {
          status?: string;
          summary?: { liveSetsCreated?: number };
        };
      };
    };
  };
  actions: Array<{ name: string }>;
};

function waitForStoryGet(page: Page, storyId: string) {
  return page.waitForResponse(
    (response) =>
      response.url().includes(`/api/stories/${storyId}`) &&
      !response.url().includes("/validation") &&
      response.request().method() === "GET" &&
      response.ok(),
  );
}

function entityIdRoot(storyId: string): string {
  return `story_${storyId.replace(/-/g, "_")}`;
}

function createLegacyWaitFollowDocument(storyId: string) {
  const root = entityIdRoot(storyId);
  const actId = `${root}_act_1`;
  const sceneId = `${root}_scene_1`;
  const entryBeatId = `${root}_beat_entry`;
  const waitHostId = `${root}_beat_wait_host`;
  const targetBeatId = `${root}_beat_target`;
  const edgeEntryWait = `${root}_edge_entry_wait`;
  const edgeWaitTarget = `${root}_edge_wait_target`;

  return satisfySetPlayReadyDocument({
    formatVersion: 1,
    id: storyId,
    title: "Untitled story",
    version: "1.0.0",
    entry: { actId, sceneId, beatId: entryBeatId },
    acts: [{ id: actId, name: "Act 1", title: "Act 1", order: 1 }],
    scenes: [
      {
        id: sceneId,
        name: "Scene entry",
        title: "Scene entry",
        entryBeatId: entryBeatId,
        attachedSetIds: ["play_ready_stage"],
        activeSetId: "play_ready_stage",
        attachedCharacterIds: ["bob"],
        characterSetPlayStart: {
          bob: { play_ready_stage: { present: true } },
        },
      },
    ],
    beats: [
      {
        id: entryBeatId,
        sceneId,
        kind: "narration",
        name: "Entry beat",
        title: "Entry beat",
        body: { text: "Begin the wait-follow journey." },
      },
      {
        id: waitHostId,
        sceneId,
        kind: "narration",
        name: "Wait host",
        title: "Wait host",
        body: { text: "Waiting for Bob to leave the stage." },
        reactions: [
          {
            on: "characterLeftSet",
            when: { characterId: "bob", setId: "play_ready_stage" },
            do: [{ op: "followEdge", edgeId: edgeWaitTarget }],
          },
        ],
      },
      {
        id: targetBeatId,
        sceneId,
        kind: "narration",
        name: "Target beat",
        title: "Target beat",
        body: { text: "You followed to the target." },
      },
    ],
    edges: {
      actScene: [],
      sceneBeat: [],
      beat: [
        { id: edgeEntryWait, fromBeatId: entryBeatId, toBeatId: waitHostId },
        { id: edgeWaitTarget, fromBeatId: waitHostId, toBeatId: targetBeatId },
      ],
    },
    libraries: {
      characters: [{ id: "bob", name: "Bob" }],
      sets: [
        {
          id: "play_ready_stage",
          name: "Stage",
          locations: [{ id: "play_ready_spot", name: "Spot" }],
        },
      ],
      attributes: [],
      objects: [],
      plotElements: [],
      locations: [],
      flags: [],
      assets: [],
    },
    randomEncounterAllowances: [],
  });
}

test.describe("migration follow-wait convert", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("API-PUT legacy wait-follow converts, banner lists hubs, and Play reaches the target beat", async ({
    page,
  }) => {
    test.setTimeout(120_000);

    await registerFreshAuthor(page);
    const { storyId, title } = await createStoryViaApi(page);
    const legacy = createLegacyWaitFollowDocument(storyId);
    delete (legacy as { authoringMeta?: unknown }).authoringMeta;

    await putStoryDocument(page, storyId, title, legacy);
    const storyGet = waitForStoryGet(page, storyId);
    await openStoryWorkspace(page, storyId);

    const envelope = (await (await storyGet).json()) as StoryEnvelope;
    const migration = envelope.properties.document.authoringMeta?.liveSetBeatsMigration;
    expect(migration?.status).toBe("complete");
    expect((migration?.summary?.liveSetsCreated ?? 0) >= 1).toBe(true);
    expect(envelope.actions.map((action) => action.name)).toContain("play");
    const waitLiveSet = envelope.properties.document.beats.find(
      (beat) => beat.kind === "liveSet",
    ) as { body?: { listeners?: Array<{ on?: string }> } } | undefined;
    expect(waitLiveSet).toBeDefined();
    expect(waitLiveSet?.body?.listeners?.[0]?.on).toBe("characterLeftSet");

    await expect(page.getByTestId("live-set-migration-banner")).toBeVisible();
    await expect(page.getByTestId("live-set-conversion-summary")).toContainText(/Live Set beats/);

    const playButton = page.getByRole("button", { name: /play story/i });
    await expect(playButton).toBeEnabled();
    const playStoryFetch = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await playButton.click();
    const playStory = (await (await playStoryFetch).json()) as StoryEnvelope;
    const playLiveSet = playStory.properties.document.beats.find(
      (beat) => beat.kind === "liveSet",
    );
    expect(playLiveSet).toBeDefined();

    const dialog = page.getByRole("dialog", { name: /story player/i });
    await expect(dialog).toBeVisible();
    await expect
      .poll(async () => dialog.getByLabel(/bob — stage action/i).isVisible(), {
        timeout: 30_000,
      })
      .toBe(true);

    await expect(dialog.getByText(/Live on stage/i)).toBeVisible({ timeout: 30_000 });
    await expect(dialog.getByLabel(/bob — stage action/i)).toBeVisible();
  });
});