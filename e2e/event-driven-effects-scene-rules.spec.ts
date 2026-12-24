import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import {
  createStoryViaApi,
  openStoryWorkspace,
  putStoryDocument,
  satisfySetPlayReadyDocument,
  withCompleteStamp,
} from "./helpers/seed-story";

test.describe("event-driven effects scene rules", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("author increments via scene rules and play proves gated narration while on another beat", async ({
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

    const sceneId = document.entry.sceneId;
    const entryBeatId = document.entry.beatId;
    const otherBeatId = `${entryBeatId}_other`;
    const choiceId = `choice_gate_${sceneId}`;
    const targetId = `narr_ok_${sceneId}`;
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
        id: otherBeatId,
        sceneId,
        kind: "narration",
        title: "Other beat",
        name: "Other beat",
        body: { text: "Standing here.", showContinue: true },
      },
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
          text: "Scene rule increment raised the scene counter to one.",
          showContinue: true,
        },
      },
    );

    document.edges.beat.push(
      { id: "edge_entry_other", fromBeatId: entryBeatId, toBeatId: otherBeatId },
      { id: "edge_other_choice", fromBeatId: otherBeatId, toBeatId: choiceId },
      {
        id: "edge_yes",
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
        id: "edge_no",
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

    document.scenes = document.scenes.map((scene) =>
      scene.id === sceneId
        ? {
            ...scene,
            sceneRules: [
              {
                id: "scene_rule_entry_entered",
                on: "beat.entered",
                when: { beatId: entryBeatId },
                graph: {
                  nodes: [
                    { id: "scene_rule_entry_entered_event", type: "event" },
                    {
                      id: "scene_rule_entry_entered_apply",
                      type: "applyEffects",
                      effects: [
                        {
                          op: "increment",
                          key: `scenes.${sceneId}.${attrMachineName}`,
                          delta: 1,
                        },
                      ],
                    },
                  ],
                  edges: [
                    {
                      id: "scene_rule_entry_entered_edge",
                      source: "scene_rule_entry_entered_event",
                      target: "scene_rule_entry_entered_apply",
                    },
                  ],
                },
              },
            ],
          }
        : scene,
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
    await page.getByRole("link", { name: /edit scene rules/i }).click();
    await expect(page.getByRole("heading", { name: /^scene rules$/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /^add listener$/i })).toBeVisible();

    await page.getByRole("link", { name: /back to scene graph/i }).click();
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible({ timeout: 15_000 });

    const playButton = page.getByRole("button", { name: /play story/i });
    await expect(playButton).toBeEnabled({ timeout: 30_000 });
    await playButton.click();

    const player = page.getByRole("dialog", { name: /story player/i });
    await expect(player).toBeVisible({ timeout: 20_000 });

    const continueButton = player.getByRole("button", { name: /continue/i });
    await expect(continueButton).toBeVisible({ timeout: 20_000 });
    await expect(continueButton).toBeEnabled({ timeout: 20_000 });
    await continueButton.click();
    await expect(player.getByText("Standing here.")).toBeVisible();
    await expect(continueButton).toBeEnabled();
    await continueButton.click();
    await expect(player.getByText(/Did the counter reach one/i)).toBeVisible();

    await player.getByRole("button", { name: /^yes$/i }).click();
    await expect(
      page.getByText(/Scene rule increment raised the scene counter to one/i),
    ).toBeVisible({ timeout: 15_000 });
  });
});