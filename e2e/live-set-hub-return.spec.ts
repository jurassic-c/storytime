import { expect, test } from "@playwright/test";

import {
  openStackedLiveSetListenerSections,
  registerFreshAuthor,
  selectCanvasBeatAndOpenEditor,
} from "./auth-helpers";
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

async function seedLiveSetFootnoteStory(page: import("@playwright/test").Page) {
  const { storyId, title, document: baseDocument } = await createStoryViaApi(page);
  const document = baseDocument as {
    entry: { sceneId: string; beatId: string };
    beats: Array<Record<string, unknown>>;
    edges: { beat: Array<Record<string, unknown>> };
  };
  const root = entityIdRoot(storyId);
  const liveSetId = `${root}_live_hub`;
  const sceneId = document.entry.sceneId;
  const entryBeatId = document.entry.beatId;
  document.beats.push({
    id: liveSetId,
    sceneId,
    kind: "liveSet",
    title: "Bar floor hub",
    name: "Bar floor hub",
    body: {
      listeners: [
        {
          id: `${root}_listener`,
          on: "beat.entered",
          when: { beatId: liveSetId },
          graph: { nodes: [{ id: "n1", type: "event" }], edges: [] },
        },
      ],
    },
  });
  document.edges.beat.push({
    id: `${root}_edge_entry_ls`,
    fromBeatId: entryBeatId,
    toBeatId: liveSetId,
    kind: "default",
  });
  await putStoryDocument(
    page,
    storyId,
    title,
    withCompleteStamp(satisfySetPlayReadyDocument(document)),
  );
  return { storyId, liveSetId, sceneId };
}

async function seedHubReturnPlayStory(page: import("@playwright/test").Page) {
  await registerFreshAuthor(page);
  const { storyId, title, document: baseDocument } = await createStoryViaApi(page);
  const document = baseDocument as {
    entry: { actId: string; sceneId: string; beatId: string };
    scenes: Array<Record<string, unknown>>;
    beats: Array<Record<string, unknown>>;
    edges: { beat: Array<Record<string, unknown>> };
    libraries: Record<string, unknown>;
  };

  const root = entityIdRoot(storyId);
  const entryBeatId = document.entry.beatId;
  const sceneId = document.entry.sceneId;
  const hubId = `${root}_hub`;
  const moveId = `${root}_move`;
  const chainId = `${root}_chain`;
  const welcomeId = `${root}_welcome`;
  const setId = "play_ready_stage";
  const boothId = "booth_a";

  const scene = document.scenes.find((item) => item.id === sceneId);
  if (scene) {
    scene.attachedSetIds = [setId];
    scene.activeSetId = setId;
    scene.attachedCharacterIds = ["alice"];
    scene.characterSetPlayStart = {
      alice: { [setId]: { present: true } },
    };
  }

  document.libraries.characters = [{ id: "alice", name: "Alice" }];
  document.libraries.flags = [{ key: "departed_hub", initial: false }];

  document.beats.push(
    {
      id: hubId,
      sceneId,
      kind: "liveSet",
      title: "Bar floor hub",
      name: "Bar floor hub",
      beatListeners: [
        {
          id: `${root}_lst_mark_depart`,
          on: "beat.entered",
          when: { beatId: hubId },
          stateCondition: {
            op: "not",
            gate: { op: "eq", source: "flag", key: "departed_hub", value: true },
          },
          graph: {
            nodes: [
              { id: "n_mark", type: "event" },
              {
                id: "n_apply_mark",
                type: "applyEffects",
                effects: [{ op: "setFlag", key: "departed_hub", value: true }],
              },
            ],
            edges: [{ id: "e_mark", source: "n_mark", target: "n_apply_mark" }],
          },
        },
      ],
      body: {
        listeners: [
          {
            id: `${root}_lst_depart`,
            on: "beat.entered",
            when: { beatId: hubId },
            stateCondition: {
              op: "not",
              gate: { op: "eq", source: "flag", key: "departed_hub", value: true },
            },
            graph: {
              nodes: [
                { id: "n_evt", type: "event" },
                {
                  id: "n_cond",
                  type: "stateCondition",
                  condition: {
                    op: "not",
                    gate: { op: "eq", source: "flag", key: "departed_hub", value: true },
                  },
                },
                { id: "n_fp", type: "followPath", edgeId: `${root}_edge_hub_move` },
              ],
              edges: [
                { id: "e1", source: "n_evt", target: "n_cond" },
                { id: "e2", source: "n_cond", target: "n_fp" },
              ],
            },
          },
          {
            id: `${root}_lst_welcome`,
            on: "beat.entered",
            when: { beatId: hubId },
            stateCondition: {
              op: "eq",
              source: "flag",
              key: "departed_hub",
              value: true,
            },
            graph: {
              nodes: [
                { id: "n_w", type: "event" },
                {
                  id: "n_w_cond",
                  type: "stateCondition",
                  condition: {
                    op: "eq",
                    source: "flag",
                    key: "departed_hub",
                    value: true,
                  },
                },
                { id: "n_w_fp", type: "followPath", edgeId: `${root}_edge_hub_welcome` },
              ],
              edges: [
                { id: "e_w1", source: "n_w", target: "n_w_cond" },
                { id: "e_w2", source: "n_w_cond", target: "n_w_fp" },
              ],
            },
          },
        ],
      },
    },
    {
      id: moveId,
      sceneId,
      kind: "moveCharacter",
      title: "Move Alice",
      name: "Move Alice",
      body: {
        steps: [
          {
            op: "moveCharacterToLocation",
            characterId: "alice",
            setId,
            locationId: boothId,
          },
        ],
      },
    },
    {
      id: chainId,
      sceneId,
      kind: "narration",
      title: "Chain beat",
      name: "Chain beat",
      body: { text: "Away from hub on the chain." },
    },
    {
      id: welcomeId,
      sceneId,
      kind: "narration",
      title: "Welcome back",
      name: "Welcome back",
      body: { text: "Welcome back to the bar floor.", showContinue: true },
    },
  );

  document.edges.beat.push(
    { id: `${root}_edge_entry_hub`, fromBeatId: entryBeatId, toBeatId: hubId, kind: "default" },
    { id: `${root}_edge_hub_move`, fromBeatId: hubId, toBeatId: moveId, kind: "default" },
    { id: `${root}_edge_move_chain`, fromBeatId: moveId, toBeatId: chainId, kind: "default" },
    { id: `${root}_edge_chain_hub`, fromBeatId: chainId, toBeatId: hubId, kind: "default" },
    { id: `${root}_edge_hub_welcome`, fromBeatId: hubId, toBeatId: welcomeId, kind: "default" },
  );

  const stamped = withCompleteStamp(satisfySetPlayReadyDocument(document));
  const libraries = stamped.libraries as {
    sets?: Array<{ id: string; name?: string; locations?: Array<{ id: string; name: string }> }>;
  };
  libraries.sets = [
    {
      id: setId,
      name: "Play ready stage",
      locations: [{ id: boothId, name: "Booth A" }],
    },
  ];

  await putStoryDocument(page, storyId, title, stamped);

  return storyId;
}

test.describe("live set hub return", () => {
  for (const width of [375, 1280] as const) {
    test.describe(`${width}px`, () => {
      test.use({ viewport: { width, height: 720 } });

      test("Live Set beat editor without retired scene-wide footnote", async ({ page }) => {
        test.setTimeout(120_000);
        await registerFreshAuthor(page);
        const { storyId, sceneId } = await seedLiveSetFootnoteStory(page);
        if (width === 375) {
          await page.goto(`/stories/${storyId}/scenes/${sceneId}/beats`);
          await page.waitForResponse(
            (response) =>
              response.url().includes(`/api/stories/${storyId}`) &&
              response.request().method() === "GET" &&
              response.ok(),
          );
        } else {
          await openStoryWorkspace(page, storyId);
          await page
            .getByRole("tree", { name: /outline/i })
            .getByRole("button", { name: /scene entry/i })
            .click();
          await page.getByRole("button", { name: /edit beats/i }).click();
        }
        await selectCanvasBeatAndOpenEditor(page, /bar floor hub/i);

        await expect(
          page.getByText(/Scene-wide effects still run from Live Set listeners/i),
        ).toHaveCount(0);
        const footnote = page.getByTestId("live-set-hub-return-footnote");
        await expect(footnote).toContainText(
          /Follow path.*runs only while play is on this Live Set/i,
        );
        await expect(footnote).toContainText(/Scene rules/i);
        if (width === 375) {
          await openStackedLiveSetListenerSections(page);
        }
        await expect(page.getByRole("button", { name: /^add listener$/i })).toHaveCount(2);
      });

      test("play uses beat.entered on hub return without replaying chain away", async ({
        page,
      }) => {
        test.setTimeout(120_000);
        const storyId = await seedHubReturnPlayStory(page);
        await openStoryWorkspace(page, storyId);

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
        await expect
          .poll(
            async () => dialog.getByText("Welcome back to the bar floor.").isVisible(),
            { timeout: 30_000 },
          )
          .toBe(true);
      });
    });
  }
});