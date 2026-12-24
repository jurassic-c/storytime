import { expect, test } from "@playwright/test";

import {
  addBeatFromMenu,
  connectBeatsOnCanvas,
  registerFreshAuthor,
  returnToSceneBeatGraphAfterReload,
} from "./auth-helpers";

const BEAT_EDGE_KEYS = new Set([
  "id",
  "fromBeatId",
  "toBeatId",
  "kind",
  "label",
  "gates",
  "effects",
]);

test("persists non-default connection anchors across save and reload", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const initialList = page.waitForResponse(
    (response) =>
      response.url().includes("/api/stories") &&
      response.request().method() === "GET" &&
      response.ok(),
  );
  await registerFreshAuthor(page);
  await initialList;

  const createResponse = page.waitForResponse(
    (response) =>
      response.url().includes("/api/stories") &&
      response.request().method() === "POST" &&
      response.status() === 201,
  );
  await page.getByRole("button", { name: /^new story$/i }).first().click();
  const created = await createResponse;
  const createdBody = await created.json();
  const storyId = createdBody.properties.id as string;

  const openStory = page.waitForResponse(
    (response) =>
      response.url().includes(`/api/stories/${storyId}`) &&
      response.request().method() === "GET" &&
      response.ok(),
  );
  await page.getByRole("button", { name: /^open$/i }).click();
  await openStory;

  await page.getByRole("button", { name: /edit beats/i }).click();
  await expect(page).toHaveURL(new RegExp(`/stories/${storyId}/scenes/.+/beats`));

  await addBeatFromMenu(page, "narration");
  await addBeatFromMenu(page, "narration");

  const pane = page.getByTestId("beat-canvas-pane");
  await expect(pane).toBeVisible();

  const sourceBeat = pane
    .getByRole("button", { name: /narration beat entry beat/i })
    .first();
  const targetBeat = pane.getByRole("button", { name: /narration beat 2/i }).first();
  await expect(sourceBeat).toBeVisible();
  await expect(targetBeat).toBeVisible();

  const layoutBefore = await sourceBeat.evaluate((el) => {
    const card = el as HTMLElement;
    return { width: card.offsetWidth, height: card.offsetHeight };
  });

  await connectBeatsOnCanvas(page, /narration beat entry beat/i, /narration beat 2/i, {
    fromHandle: "s",
    toHandle: "n",
  });

  await pane.click({ position: { x: 12, y: 12 } });

  const handleLayoutOk = await sourceBeat.evaluate(
    (el, before) => {
      const card = el as HTMLElement;
      const cardUnchanged =
        card.offsetWidth === before.width && card.offsetHeight === before.height;
      const south = card.querySelector(
        '.react-flow__handle[data-handleid="s"]',
      ) as HTMLElement | null;
      if (!south) {
        return { cardUnchanged: false, handleAbsolute: false, onSouthEdge: false };
      }
      const style = window.getComputedStyle(south);
      const handleAbsolute = style.position === "absolute";
      const cardRect = card.getBoundingClientRect();
      const handleRect = south.getBoundingClientRect();
      const onSouthEdge =
        Math.abs(handleRect.top + handleRect.height / 2 - cardRect.bottom) < 12;
      const midX = cardRect.left + cardRect.width / 2;
      const midY = cardRect.top + cardRect.height / 2;
      const expectedCenters: Record<string, { x: number; y: number }> = {
        n: { x: midX, y: cardRect.top },
        ne: { x: cardRect.right, y: cardRect.top },
        e: { x: cardRect.right, y: midY },
        se: { x: cardRect.right, y: cardRect.bottom },
        s: { x: midX, y: cardRect.bottom },
        sw: { x: cardRect.left, y: cardRect.bottom },
        w: { x: cardRect.left, y: midY },
        nw: { x: cardRect.left, y: cardRect.top },
      };
      const misplacedAnchors = Object.entries(expectedCenters)
        .filter(([anchor, expected]) => {
          const handle = card.querySelector(
            `.react-flow__handle[data-handleid="${anchor}"]`,
          ) as HTMLElement | null;
          if (!handle) {
            return true;
          }
          const rect = handle.getBoundingClientRect();
          const centerX = rect.left + rect.width / 2;
          const centerY = rect.top + rect.height / 2;
          return Math.abs(centerX - expected.x) > 8 || Math.abs(centerY - expected.y) > 8;
        })
        .map(([anchor]) => anchor);
      return { cardUnchanged, handleAbsolute, onSouthEdge, misplacedAnchors };
    },
    layoutBefore,
  );
  expect(handleLayoutOk.cardUnchanged).toBe(true);
  expect(handleLayoutOk.handleAbsolute).toBe(true);
  expect(handleLayoutOk.onSouthEdge).toBe(true);
  expect(handleLayoutOk.misplacedAnchors).toEqual([]);

  const saveResponse = page.waitForResponse(
    (response) =>
      response.url().includes(`/api/stories/${storyId}`) &&
      response.request().method() === "PUT" &&
      response.ok(),
  );
  await page.getByRole("button", { name: /^save$/i }).click();
  const saved = await saveResponse;
  const savedBody = await saved.json();
  const document = savedBody.properties.document as {
    edges: { beat: Array<Record<string, unknown>> };
    clientHints?: {
      editor?: {
        layout?: { beatPath?: Record<string, { from: string; to: string }> };
      };
    };
  };

  const beatPathLayout = document.clientHints?.editor?.layout?.beatPath;
  expect(beatPathLayout).toBeTruthy();
  const pathIds = Object.keys(beatPathLayout ?? {});
  expect(pathIds.length).toBeGreaterThan(0);
  const pathId = pathIds[0]!;
  expect(beatPathLayout![pathId]).toEqual({ from: "s", to: "n" });

  const edgeRow = document.edges.beat.find((row) => row.fromBeatId && row.toBeatId);
  expect(edgeRow).toBeTruthy();
  for (const key of Object.keys(edgeRow!)) {
    expect(BEAT_EDGE_KEYS.has(key)).toBe(true);
  }

  await page.reload();
  const reloaded = await page.request.get(`/api/stories/${storyId}`);
  expect(reloaded.ok()).toBe(true);
  const reloadedBody = await reloaded.json();
  const reloadedDoc = reloadedBody.properties.document as {
    clientHints?: {
      editor?: {
        layout?: { beatPath?: Record<string, { from: string; to: string }> };
      };
    };
  };
  expect(reloadedDoc.clientHints?.editor?.layout?.beatPath?.[pathId]).toEqual({
    from: "s",
    to: "n",
  });

  await returnToSceneBeatGraphAfterReload(page);
  const edge = pane.locator(".react-flow__edge").first();
  await expect(edge).toBeVisible();
  await expect(pane.locator(".react-flow__edge")).toHaveCount(1);
});