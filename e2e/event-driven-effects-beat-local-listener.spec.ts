import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import {
  createStoryViaApi,
  openStoryWorkspace,
  satisfySetPlayReadyDocument,
  withCompleteStamp,
} from "./helpers/seed-story";

test.describe("event-driven effects beat-local listener", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("beat listener increment on move beat applies only while that beat is active", async ({
    page,
  }) => {
    await registerFreshAuthor(page);
    const { storyId, title, document: baseDocument } = await createStoryViaApi(page);
    const document = baseDocument as {
      entry: { actId: string; sceneId: string; beatId: string };
      beats: Array<Record<string, unknown>>;
      scenes: Array<Record<string, unknown>>;
      edges: { beat: Array<Record<string, unknown>> };
      entityAttributeDefinitions: Record<string, unknown>;
    };

    const sceneId = document.entry.sceneId;
    const entryBeatId = document.entry.beatId;
    const activeBeatId = `${document.entry.beatId}_active`;
    const afterActiveId = `${activeBeatId}_done`;
    const choiceId = `choice_gate_${sceneId}`;
    const targetId = `narr_ok_${sceneId}`;
    const attrMachineName = "fear";

    document.entityAttributeDefinitions = {
      story: [],
      act: [],
      scene: [{ machineName: attrMachineName, label: "Fear", valueType: "integer" }],
      beat: [],
      character: [],
    };

    const entryBeat = document.beats.find((beat) => beat.id === entryBeatId);
    if (entryBeat && typeof entryBeat.body === "object" && entryBeat.body) {
      entryBeat.body = { ...(entryBeat.body as object), showContinue: true };
    }

    document.beats.push(
      {
        id: activeBeatId,
        sceneId,
        kind: "narration",
        title: "Beat with listener",
        name: "Beat with listener",
        body: { text: "Only on this beat.", showContinue: true },
        beatListeners: [
          {
            id: "bl_fear",
            on: "beat.entered",
            when: { beatId: activeBeatId },
            graph: {
              nodes: [
                { id: "n_evt", type: "event" },
                {
                  id: "n_fx",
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
              edges: [{ id: "e1", source: "n_evt", target: "n_fx" }],
            },
          },
        ],
      },
      {
        id: afterActiveId,
        sceneId,
        kind: "narration",
        title: "After active beat",
        body: { text: "Past the beat with the listener.", showContinue: true },
      },
      {
        id: choiceId,
        sceneId,
        kind: "choice",
        title: "Gate check",
        body: { text: "Did fear reach two without an extra beat-local tick on this beat?" },
      },
      {
        id: targetId,
        sceneId,
        kind: "narration",
        title: "Confirmed",
        body: {
          text: "Beat-local listener fired only on its beat; scene rule on the next beat added the second tick.",
          showContinue: true,
        },
      },
    );

    document.edges.beat.push(
      { id: "edge_to_active", fromBeatId: entryBeatId, toBeatId: activeBeatId },
      { id: "edge_active_done", fromBeatId: activeBeatId, toBeatId: afterActiveId },
      { id: "edge_after_choice", fromBeatId: afterActiveId, toBeatId: choiceId },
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
            value: 2,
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
            value: 3,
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
                id: "scene_rule_after_entered",
                on: "beat.entered",
                when: { beatId: afterActiveId },
                graph: {
                  nodes: [
                    { id: "sr_evt", type: "event" },
                    {
                      id: "sr_apply",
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
                  edges: [{ id: "sr_edge", source: "sr_evt", target: "sr_apply" }],
                },
              },
            ],
          }
        : scene,
    );

    const stamped = withCompleteStamp(
      satisfySetPlayReadyDocument(document as Record<string, unknown>),
    );

    const putResponse = await page.request.put(`/api/stories/${storyId}`, {
      data: { title, document: stamped },
    });
    expect(putResponse.ok()).toBe(true);
    const putBody = await putResponse.json();
    expect(putBody).toHaveProperty("properties");
    expect(putBody).toHaveProperty("links");
    expect(putBody).toHaveProperty("actions");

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

    const player = page.getByRole("dialog", { name: /story player/i });
    await expect(player).toBeVisible();

    const continueButton = player.getByRole("button", { name: /^continue$/i });
    await expect(continueButton).toBeEnabled();
    await continueButton.click();
    await expect(continueButton).toBeEnabled();
    await continueButton.click();
    await expect(player.getByText(/Past the beat with the listener/i)).toBeVisible();
    await expect(continueButton).toBeEnabled();
    await continueButton.click();
    await expect(player.getByText(/Did fear reach two/i)).toBeVisible();

    await player.getByRole("button", { name: /^yes$/i }).click();
    await expect(
      player.getByText(
        /Beat-local listener fired only on its beat; scene rule on the next beat added the second tick/i,
      ),
    ).toBeVisible({ timeout: 15_000 });
  });
});