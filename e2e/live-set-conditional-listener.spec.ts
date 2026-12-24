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

test.describe("live set conditional listener", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("scene rule apply runs only when story flag matches state condition", async ({ page }) => {
    test.setTimeout(120_000);

    await registerFreshAuthor(page);
    const { storyId, title, document: baseDocument } = await createStoryViaApi(page);
    const document = baseDocument as {
      entry: { actId: string; sceneId: string; beatId: string };
      beats: Array<Record<string, unknown>>;
      scenes: Array<Record<string, unknown>>;
      edges: { beat: Array<Record<string, unknown>> };
    };

    const root = entityIdRoot(storyId);
    const entryBeatId = document.entry.beatId;
    const sceneId = document.entry.sceneId;
    const liveSetId = `${root}_live_hub`;
    const choiceId = `${root}_choice_gate`;
    const edgeEntryChoice = `${root}_edge_entry_choice`;
    const edgeYesId = `${root}_edge_yes`;
    const edgeNoId = `${root}_edge_no`;
    const targetId = `${root}_beat_confirmed`;
    const ruleId = `${root}_scene_rule_cond`;
    const phaseKey = "bar_phase";
    const ranKey = "conditional_ran";

    const entryBeat = document.beats.find((beat) => beat.id === entryBeatId);
    if (entryBeat && typeof entryBeat.body === "object" && entryBeat.body) {
      entryBeat.body = { ...(entryBeat.body as object), showContinue: true };
    }

    const stateCondition = {
      op: "not",
      gate: { op: "eq", source: "flag", key: phaseKey, value: 2 },
    };

    const scene = document.scenes.find((item) => item.id === sceneId);
    if (scene) {
      scene.sceneRules = [
        {
          id: ruleId,
          on: "beat.entered",
          when: { beatId: entryBeatId },
          stateCondition,
          graph: {
            nodes: [
              { id: `${ruleId}_event`, type: "event" },
              {
                id: `${ruleId}_condition`,
                type: "stateCondition",
                condition: stateCondition,
              },
              {
                id: `${ruleId}_apply`,
                type: "applyEffects",
                effects: [{ op: "setFlag", key: ranKey, value: true }],
              },
            ],
            edges: [
              {
                id: `${ruleId}_edge_evt_cond`,
                source: `${ruleId}_event`,
                target: `${ruleId}_condition`,
              },
              {
                id: `${ruleId}_edge_chain_apply`,
                source: `${ruleId}_condition`,
                target: `${ruleId}_apply`,
              },
            ],
          },
        },
      ];
    }

    document.beats.push(
      {
        id: liveSetId,
        sceneId,
        kind: "liveSet",
        title: "Live Set hub",
        name: "Live Set hub",
        body: { listeners: [] },
      },
      {
        id: choiceId,
        sceneId,
        kind: "choice",
        title: "Gate check",
        name: "Gate check",
        body: { text: "Did the conditional flag run?" },
      },
      {
        id: targetId,
        sceneId,
        kind: "narration",
        title: "Confirmed",
        name: "Confirmed",
        body: {
          text: "Conditional scene rule applied.",
          showContinue: true,
        },
      },
    );

    const libraries = (document.libraries ?? {}) as {
      flags?: Array<{ key: string; initial: boolean | number }>;
    };
    document.libraries = libraries;
    libraries.flags = [
      { key: phaseKey, initial: 0 },
      { key: ranKey, initial: false },
    ];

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
        gates: [{ op: "eq", source: "flag", key: ranKey, value: true }],
      },
      {
        id: edgeNoId,
        fromBeatId: choiceId,
        toBeatId: targetId,
        kind: "choice",
        label: "No",
        gates: [{ op: "eq", source: "flag", key: ranKey, value: false }],
      },
    );

    await putStoryDocument(
      page,
      storyId,
      title,
      withCompleteStamp(satisfySetPlayReadyDocument(document as Record<string, unknown>)),
    );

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
    await expect(dialog.getByRole("button", { name: /^continue$/i })).toBeVisible({
      timeout: 15_000,
    });
    await dialog.getByRole("button", { name: /^continue$/i }).click();

    await expect(dialog.getByText(/gate check/i)).toBeVisible({ timeout: 10_000 });
    const yesOption = dialog.getByRole("button", { name: /^yes$/i });
    await expect(yesOption).toBeEnabled();
    await yesOption.click();
    await expect(dialog.getByText(/conditional scene rule applied/i)).toBeVisible({
      timeout: 10_000,
    });
  });
});