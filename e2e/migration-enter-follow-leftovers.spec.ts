import { expect, test, type Page } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import {
  createStoryViaApi,
  openStoryWorkspace,
  putStoryDocument,
  satisfySetPlayReadyDocument,
} from "./helpers/seed-story";

function entityIdRoot(storyId: string): string {
  return `story_${storyId.replace(/-/g, "_")}`;
}

function emptyLibraries() {
  return {
    characters: [],
    attributes: [],
    objects: [],
    plotElements: [],
    locations: [],
    sets: [] as Array<{ id: string; name: string }>,
    flags: [] as Array<{ key: string; initial: boolean }>,
    assets: [],
  };
}

type StoryEnvelope = {
  properties: {
    title: string;
    document: {
      beats: unknown[];
      authoringMeta?: {
        liveSetBeatsMigration?: {
          status?: string;
          leftovers?: Array<{ code: string; message: string; beatId?: string }>;
        };
      };
    };
  };
  actions: Array<{ name: string }>;
};

function createLegacyContinueHubDocument(storyId: string) {
  const root = entityIdRoot(storyId);
  const actId = `${root}_act_1`;
  const sceneId = `${root}_scene_1`;
  const entryBeatId = `${root}_beat_1`;
  const hubBeatId = `${root}_beat_hub`;
  const pathEdgeId = `${root}_edge_hub`;

  return satisfySetPlayReadyDocument({
    formatVersion: 1,
    id: storyId,
    title: "Untitled story",
    version: "1.0.0",
    entry: { actId, sceneId, beatId: entryBeatId },
    acts: [{ id: actId, title: "Act 1", order: 1 }],
    scenes: [{ id: sceneId, title: "Scene entry", entryBeatId }],
    beats: [
      {
        id: entryBeatId,
        sceneId,
        kind: "narration",
        title: "Entry beat",
        body: { text: "Pause here before the hub." },
        reactions: [
          {
            on: "beat.entered",
            do: [
              { op: "revealContinue" },
              { op: "followEdge", edgeId: pathEdgeId },
            ],
          },
        ],
      },
      {
        id: hubBeatId,
        sceneId,
        kind: "narration",
        title: "Hub beat",
        body: { text: "You arrived at the hub." },
      },
    ],
    edges: {
      actScene: [{ id: `${root}_edge_act_scene`, fromActId: actId, toSceneId: sceneId }],
      sceneBeat: [
        { id: `${root}_edge_scene_beat`, fromSceneId: sceneId, toBeatId: entryBeatId },
      ],
      beat: [{ id: pathEdgeId, fromBeatId: entryBeatId, toBeatId: hubBeatId }],
    },
    libraries: emptyLibraries(),
    randomEncounterAllowances: [],
    clientHints: {},
  });
}

test.describe("Live Set migration enter-follow leftovers", () => {
  test("continue + follow legacy document lists named leftovers and blocks Play", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await registerFreshAuthor(page);
    const { storyId, title } = await createStoryViaApi(page);
    const legacy = createLegacyContinueHubDocument(storyId);

    await putStoryDocument(page, storyId, title, legacy, { allowLegacyPacing: true });

    await openStoryWorkspace(page, storyId);
    const loaded = await page.request.get(`/api/stories/${storyId}`);
    expect(loaded.ok()).toBeTruthy();
    const envelope = (await loaded.json()) as StoryEnvelope;
    expect(envelope).toHaveProperty("properties");
    expect(envelope).toHaveProperty("actions");
    const migration = envelope.properties.document.authoringMeta?.liveSetBeatsMigration;

    expect(migration?.status).toBe("needs_author");
    expect(migration?.leftovers?.map((item) => item.code)).toEqual([
      "MIGRATION_IMMEDIATE_ENTER_FOLLOW",
      "MIGRATION_CONTINUE_WITH_WAIT",
    ]);
    expect(
      envelope.properties.document.beats.some(
        (beat) => (beat as { kind?: string }).kind === "liveSet",
      ),
    ).toBe(false);
    expect(envelope.actions.map((action) => action.name)).not.toContain("play");

    await expect(page.getByRole("button", { name: /play story/i })).toBeDisabled();
    await expect(page.getByTestId("live-set-conversion-summary")).toContainText(
      /follow-on-enter/i,
    );
    await expect(page.getByTestId("live-set-conversion-summary")).toContainText(
      /reveal continue/i,
    );
    await expect(page.getByRole("link", { name: /open beat/i }).first()).toBeVisible();
  });

  test("two wait hosts sharing an event lists MIGRATION_SHARED_WAIT_EVENT", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await registerFreshAuthor(page);
    const { storyId, title } = await createStoryViaApi(page);
    const root = entityIdRoot(storyId);
    const actId = `${root}_act`;
    const sceneId = `${root}_scene`;
    const hostA = `${root}_host_a`;
    const hostB = `${root}_host_b`;
    const legacy = satisfySetPlayReadyDocument({
      formatVersion: 1,
      id: storyId,
      title: "Shared wait",
      version: "1.0.0",
      entry: { actId, sceneId, beatId: hostA },
      acts: [{ id: actId, title: "Act", order: 1 }],
      scenes: [{ id: sceneId, title: "Scene", entryBeatId: hostA }],
      beats: [
        {
          id: hostA,
          sceneId,
          kind: "narration",
          title: "Host A",
          body: { text: "A" },
          reactions: [
            {
              on: "characterEnteredSetLocation",
              do: [{ op: "followEdge", edgeId: `${root}_edge_a` }],
            },
          ],
        },
        {
          id: hostB,
          sceneId,
          kind: "narration",
          title: "Host B",
          body: { text: "B" },
          reactions: [
            {
              on: "characterEnteredSetLocation",
              do: [{ op: "followEdge", edgeId: `${root}_edge_b` }],
            },
          ],
        },
      ],
      edges: {
        actScene: [],
        sceneBeat: [],
        beat: [
          { id: `${root}_edge_a`, fromBeatId: hostA, toBeatId: hostB },
          { id: `${root}_edge_b`, fromBeatId: hostB, toBeatId: hostA },
        ],
      },
      libraries: emptyLibraries(),
      randomEncounterAllowances: [],
    });

    await putStoryDocument(page, storyId, title, legacy, { allowLegacyPacing: true });

    await openStoryWorkspace(page, storyId);
    const loaded = await page.request.get(`/api/stories/${storyId}`);
    expect(loaded.ok()).toBeTruthy();
    const envelope = (await loaded.json()) as StoryEnvelope;
    expect(envelope).toHaveProperty("properties");
    expect(envelope).toHaveProperty("actions");
    const codes =
      envelope.properties.document.authoringMeta?.liveSetBeatsMigration?.leftovers.map(
        (item) => item.code,
      ) ?? [];

    expect(codes).toContain("MIGRATION_SHARED_WAIT_EVENT");
    await expect(page.getByRole("button", { name: /play story/i })).toBeDisabled();
    await expect(page.getByTestId("live-set-conversion-summary")).toContainText(
      /same event/i,
    );
  });
});