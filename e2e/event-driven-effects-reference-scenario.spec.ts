import { expect, test } from "@playwright/test";

import { openConnectionEditForPath, registerFreshAuthor } from "./auth-helpers";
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

function buildReferenceDocument(
  storyId: string,
  baseDocument: {
    entry: { actId: string; sceneId: string; beatId: string };
    beats: Array<Record<string, unknown>>;
    edges: { beat: Array<Record<string, unknown>> };
    scenes: Array<Record<string, unknown>>;
    entityAttributeDefinitions: Record<string, unknown>;
  },
  options?: { includeForkGoodGate?: boolean; includeElsePath?: boolean },
) {
  const root = entityIdRoot(storyId);
  const sceneId = baseDocument.entry.sceneId;
  const entryBeatId = baseDocument.entry.beatId;
  const choiceBeatId = `${root}_alice_choice`;
  const forkBeatId = `${root}_fork_narration`;
  const narrationGoodId = `${root}_narration_good`;
  const narrationElseId = `${root}_narration_else`;
  const attrName = "chosen_option";
  const includeGate = options?.includeForkGoodGate ?? false;
  const includeElsePath = options?.includeElsePath ?? true;

  const entryBeat = baseDocument.beats.find((beat) => beat.id === entryBeatId);
  if (entryBeat && typeof entryBeat.body === "object" && entryBeat.body) {
    entryBeat.body = { ...(entryBeat.body as object), showContinue: true };
  }

  baseDocument.entityAttributeDefinitions = {
    story: [],
    act: [],
    scene: [{ machineName: attrName, label: "Chosen option", valueType: "string" }],
    beat: [],
    character: [],
  };

  baseDocument.beats.push(
    {
      id: choiceBeatId,
      sceneId,
      kind: "choice",
      title: "Alice's decision",
      name: "Alice's decision",
      body: { text: "Pick a path" },
    },
    {
      id: forkBeatId,
      sceneId,
      kind: "narration",
      title: "Fork",
      name: "Fork",
      body: { text: "The story branches here.", showContinue: true },
    },
    {
      id: narrationGoodId,
      sceneId,
      kind: "narration",
      title: "Good path",
      name: "Good path",
      body: { text: "You took the good fork.", showContinue: true },
    },
    {
      id: narrationElseId,
      sceneId,
      kind: "narration",
      title: "Else path",
      name: "Else path",
      body: { text: "You took the fallback fork.", showContinue: true },
    },
  );

  const forkGoodEdge: Record<string, unknown> = {
    id: `${root}_edge_fork_good`,
    fromBeatId: forkBeatId,
    toBeatId: narrationGoodId,
  };
  if (includeGate) {
    forkGoodEdge.gates = [
      {
        op: "eq",
        source: "attribute",
        key: `scenes.${sceneId}.${attrName}`,
        value: "good",
      },
    ];
  }

  baseDocument.edges.beat.push(
    {
      id: `${root}_edge_entry_choice`,
      fromBeatId: entryBeatId,
      toBeatId: choiceBeatId,
    },
    {
      id: `${root}_edge_choice_a`,
      fromBeatId: choiceBeatId,
      toBeatId: forkBeatId,
      kind: "choice",
      label: "Option A",
      effects: [
        {
          op: "setAttribute",
          key: `scenes.${sceneId}.${attrName}`,
          value: "good",
        },
      ],
    },
    {
      id: `${root}_edge_choice_b`,
      fromBeatId: choiceBeatId,
      toBeatId: forkBeatId,
      kind: "choice",
      label: "Option B",
      effects: [
        {
          op: "setAttribute",
          key: `scenes.${sceneId}.${attrName}`,
          value: "bad",
        },
      ],
    },
    forkGoodEdge,
  );

  if (includeElsePath) {
    baseDocument.edges.beat.push({
      id: `${root}_edge_fork_else`,
      fromBeatId: forkBeatId,
      toBeatId: narrationElseId,
      isElse: true,
    });
  }

  return {
    root,
    sceneId,
    forkBeatId,
    narrationGoodId,
    forkGoodPathId: `${root}_edge_fork_good`,
    attrKey: `scenes.${sceneId}.${attrName}`,
  };
}

test.describe("event-driven effects reference scenario", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("authors a gate in Connection Edit and saves hypermedia", async ({ page }) => {
    test.setTimeout(90_000);

    await registerFreshAuthor(page);
    const { storyId, title, document: baseDocument } = await createStoryViaApi(page);
    const document = baseDocument as Parameters<typeof buildReferenceDocument>[1];
    const { root, forkGoodPathId, attrKey } =
      buildReferenceDocument(storyId, document, {
        includeForkGoodGate: false,
        includeElsePath: false,
      });

    await putStoryDocument(
      page,
      storyId,
      title,
      withCompleteStamp(satisfySetPlayReadyDocument(document as Record<string, unknown>)),
    );

    await openStoryWorkspace(page, storyId);
    await page.getByRole("button", { name: /edit beats/i }).click();
    await expect(page.getByTestId("beat-canvas-pane")).toBeVisible({ timeout: 15_000 });

    await openConnectionEditForPath(page, forkGoodPathId);
    await page.locator("#connection-gate-path-0").selectOption("attribute");
    await page.locator("#connection-gate-key-0").fill(attrKey);
    await page.locator("#connection-gate-val-0").fill("good");
    await page.getByRole("button", { name: /save connection/i }).click();
    await expect(page.getByTestId("connection-edit-dialog")).toBeHidden();

    await expect(page.getByRole("button", { name: /^save$/i })).toBeEnabled({
      timeout: 15_000,
    });
    const [saved] = await Promise.all([
      page.waitForResponse(
        (response) =>
          response.url().includes(`/api/stories/${storyId}`) &&
          response.request().method() === "PUT" &&
          response.ok(),
        { timeout: 60_000 },
      ),
      page.getByRole("button", { name: /^save$/i }).click(),
    ]);
    const savedBody = await saved.json();
    expect(savedBody).toHaveProperty("properties");
    expect(savedBody).toHaveProperty("links");
    expect(savedBody).toHaveProperty("actions");
    const savedEdges = (
      savedBody.properties.document as { edges: { beat: Array<{ id: string }> } }
    ).edges.beat;
    const savedForkGood = savedEdges.find((edge) => edge.id === forkGoodPathId);
    expect(savedForkGood).toMatchObject({
      gates: [{ op: "eq", source: "attribute", key: attrKey, value: "good" }],
    });
    expect(root).toMatch(/^story_/);
  });

  test("plays gated good path and Else fallback after reference graph is saved", async ({
    page,
  }) => {
    test.setTimeout(120_000);

    await registerFreshAuthor(page);
    const { storyId, title, document: baseDocument } = await createStoryViaApi(page);
    const document = baseDocument as Parameters<typeof buildReferenceDocument>[1];
    buildReferenceDocument(storyId, document, { includeForkGoodGate: true });

    await putStoryDocument(
      page,
      storyId,
      title,
      withCompleteStamp(satisfySetPlayReadyDocument(document as Record<string, unknown>)),
    );

    await openStoryWorkspace(page, storyId);
    await page.getByRole("button", { name: /play story/i }).click();
    const dialog = page.getByRole("dialog", { name: /story player/i });
    await dialog.getByRole("button", { name: /continue/i }).click();
    await dialog.getByRole("button", { name: /option a/i }).click();
    await dialog.getByRole("button", { name: /continue/i }).click();
    await expect(dialog.getByText(/you took the good fork/i)).toBeVisible({ timeout: 15_000 });
    await dialog.getByRole("button", { name: /^close$/i }).click();

    await page.getByRole("button", { name: /play story/i }).click();
    await dialog.getByRole("button", { name: /continue/i }).click();
    await dialog.getByRole("button", { name: /option b/i }).click();
    await dialog.getByRole("button", { name: /continue/i }).click();
    await expect(dialog.getByText(/you took the fallback fork/i)).toBeVisible({
      timeout: 15_000,
    });
  });

  test("shows scene rules teaser on scene beat graph", async ({ page }) => {
    test.setTimeout(120_000);
    await registerFreshAuthor(page);
    const { storyId, document } = await createStoryViaApi(page);
    const sceneId = (document as { entry: { sceneId: string } }).entry.sceneId;
    await page.goto(`/stories/${storyId}/scenes/${sceneId}/beats`);
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible();
    await expect(page.getByTestId("scene-rules-teaser")).toContainText(/Scene rules/i);
    await expect(
      page.getByText(/Scene-wide effects still run from Live Set listeners/i),
    ).toHaveCount(0);
  });
});