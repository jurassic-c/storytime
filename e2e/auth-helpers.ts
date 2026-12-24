import { expect, type Locator, type Page } from "@playwright/test";

const BOOTSTRAP_EMAIL =
  process.env.BOOTSTRAP_USER_EMAIL ?? "admin@storytime.local";
const BOOTSTRAP_PASSWORD =
  process.env.BOOTSTRAP_USER_PASSWORD ?? "changeme-dev-only";

/**
 * Seed a signed-in author through the API, then open the stories list.
 * Use UI registration only when the case is covering the register form.
 */
export async function registerFreshAuthor(
  page: Page,
  options?: { displayName?: string; password?: string },
): Promise<{ email: string }> {
  const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 9)}@example.com`;
  const displayName = options?.displayName ?? "E2E Author";
  const password = options?.password ?? "password12";

  const registerResponse = await page.request.post("/api/auth/register", {
    data: {
      email,
      password,
      confirmPassword: password,
      displayName,
    },
  });
  if (!registerResponse.ok()) {
    throw new Error(
      `API register failed: ${registerResponse.status()} ${await registerResponse.text()}`,
    );
  }

  await page.goto("/stories");
  await expect(page).toHaveURL(/\/stories$/);
  return { email };
}

export async function signInWithBootstrap(page: Page) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(BOOTSTRAP_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(BOOTSTRAP_PASSWORD);

  const loginResponse = page.waitForResponse(
    (response) =>
      response.url().includes("/api/auth/login") &&
      response.request().method() === "POST" &&
      response.ok(),
  );

  await page.getByRole("button", { name: /^sign in$/i }).click();
  await loginResponse;
  await expect(page).toHaveURL(/\/stories$/);
}

export async function addBeatFromMenu(
  page: Page,
  kind:
    | "narration"
    | "choice"
    | "changeActiveSet"
    | "moveCharacter"
    | "timer"
    | "liveSet"
    | "dialog",
) {
  const label =
    kind === "narration"
      ? "Narration"
      : kind === "choice"
        ? "Choice"
        : kind === "moveCharacter"
          ? "Move character(s)"
          : kind === "timer"
            ? "Timer"
            : kind === "liveSet"
              ? "Live Set"
              : kind === "dialog"
                ? "Dialog"
                : "Change active set";
  await page.getByRole("button", { name: /^add beat$/i }).click();
  await page
    .getByRole("menuitem", { name: new RegExp(`^${label}$`, "i") })
    .click();
}

export async function openBeatEditorFromToolbar(page: Page) {
  const navigation = page.waitForURL(/\/beats\/.+/);
  await page
    .getByTestId("beat-canvas-toolbar")
    .getByRole("button", { name: /^open beat$/i })
    .click();
  await navigation;
  await expect(page.getByRole("region", { name: /beat editor/i })).toBeVisible({
    timeout: 15_000,
  });
}

export async function openBeatEditorFromOutlineRow(
  page: Page,
  beatLabel: string,
) {
  const outline = page.getByRole("tree", { name: /outline/i });
  const treeItem = outline
    .getByRole("treeitem")
    .filter({ has: page.getByRole("button", { name: beatLabel, exact: true }) });
  const navigation = page.waitForURL(/\/beats\/.+/);
  await treeItem.getByRole("button", { name: /^open beat$/i }).click();
  await navigation;
  await expect(page.getByRole("region", { name: /beat editor/i })).toBeVisible({
    timeout: 15_000,
  });
}

export async function openBeatEditorByDoubleClickingOutlineRow(
  page: Page,
  beatLabel: string,
) {
  await expect(page.getByRole("region", { name: /scene workspace/i })).toBeVisible();
  const outline = page.getByRole("tree", { name: /outline/i });
  const label = outline.getByRole("button", { name: beatLabel, exact: true });
  const navigation = page.waitForURL((url) => {
    const path = url.pathname;
    return /\/beats\/[^/]+$/.test(path);
  });
  await label.click({ clickCount: 2, delay: 80 });
  await navigation;
  await expect(page.getByRole("region", { name: /beat editor/i })).toBeVisible({
    timeout: 15_000,
  });
}

export async function openBeatEditorByDoubleClickingCanvasBeat(
  page: Page,
  beatName: RegExp,
) {
  const navigation = page.waitForURL(/\/beats\/.+/);
  await page.getByRole("button", { name: beatName }).first().dblclick();
  await navigation;
  await expect(page.getByRole("region", { name: /beat editor/i })).toBeVisible({
    timeout: 15_000,
  });
}

export async function selectCanvasBeatAndOpenEditor(
  page: Page,
  beatName: RegExp,
) {
  await expect(page.getByTestId("beat-canvas-toolbar")).toBeVisible();
  const beatButton = page.getByRole("button", { name: beatName }).first();
  await expect(beatButton).toBeVisible({ timeout: 15_000 });
  await beatButton.click();
  await openBeatEditorFromToolbar(page);
}

async function openStackedDetailsAccordion(page: Page, summaryText: string) {
  const summary = page
    .locator("details > summary")
    .filter({ hasText: new RegExp(`^\\s*${summaryText}\\s*$`, "i") });
  // Fail loudly if the accordion is missing or renamed instead of skipping silently.
  await expect(summary).toBeVisible({ timeout: 15_000 });
  const details = summary.locator("xpath=..");
  if ((await details.getAttribute("open")) === null) {
    await summary.click();
    await expect(details).toHaveAttribute("open", "");
  }
}

/** S-06 stacked Live Set beat editor: expand follow-path listener list (<1024px). */
export async function openStackedLiveSetFollowPathListeners(page: Page) {
  await openStackedDetailsAccordion(page, "Follow-path listeners");
}

/** S-06 stacked Live Set beat editor: expand beat-local listener list (<1024px). */
export async function openStackedLiveSetBeatListeners(page: Page) {
  await openStackedDetailsAccordion(page, "Beat listeners");
}

export async function openStackedLiveSetListenerSections(page: Page) {
  await openStackedLiveSetBeatListeners(page);
  await openStackedLiveSetFollowPathListeners(page);
}

async function fitBeatCanvasView(page: Page, pane: Locator) {
  const fitView = pane.locator(".react-flow__controls-fitview");
  await expect(fitView).toBeVisible();
  await fitView.click();
  // Beat canvas uses 300ms fitView transitions when focusing; let handles settle.
  await page.waitForTimeout(400);
}

async function pointerConnectHandles(
  page: Page,
  sourceHandle: Locator,
  targetHandle: Locator,
) {
  await sourceHandle.scrollIntoViewIfNeeded();
  await targetHandle.scrollIntoViewIfNeeded();
  const sourceBox = await sourceHandle.boundingBox();
  const targetBox = await targetHandle.boundingBox();
  if (!sourceBox || !targetBox) {
    throw new Error("connectBeatsOnCanvas: handle bounding box unavailable");
  }
  const fromX = sourceBox.x + sourceBox.width / 2;
  const fromY = sourceBox.y + sourceBox.height / 2;
  const toX = targetBox.x + targetBox.width / 2;
  const toY = targetBox.y + targetBox.height / 2;

  await page.mouse.move(fromX, fromY);
  await page.mouse.down();
  await page.mouse.move(fromX + 4, fromY, { steps: 2 });
  await page.mouse.move(toX, toY, { steps: 30 });
  await page.mouse.up();
}

export async function selectCanvasBeatPath(page: Page, pathId: string) {
  const pane = page.getByTestId("beat-canvas-pane");
  await expect(pane).toBeVisible({ timeout: 15_000 });
  await fitBeatCanvasView(page, pane);
  const edge = pane.locator(`.react-flow__edge[data-id="${pathId}"]`);
  await expect(edge).toHaveCount(1, { timeout: 15_000 });
  await edge.click({ force: true });
  await expect(page.getByRole("button", { name: "Edit connection" })).toBeVisible();
}

export async function openConnectionEditForPath(page: Page, pathId: string) {
  const pane = page.getByTestId("beat-canvas-pane");
  await expect(pane).toBeVisible({ timeout: 15_000 });
  await fitBeatCanvasView(page, pane);
  const edge = pane.getByTestId(`rf__edge-${pathId}`);
  await expect(edge).toHaveCount(1, { timeout: 15_000 });
  await edge.click({ force: true });
  await page.getByRole("button", { name: "Edit connection" }).click();
  await expect(page.getByTestId("connection-edit-dialog")).toBeVisible({
    timeout: 15_000,
  });
}

export async function connectBeatsOnCanvas(
  page: Page,
  fromBeatName: RegExp,
  toBeatName: RegExp,
  options?: {
    fromIndex?: number;
    toIndex?: number;
    fromHandle?: string;
    toHandle?: string;
  },
) {
  const pane = page.getByTestId("beat-canvas-pane");
  await expect(pane).toBeVisible();
  await fitBeatCanvasView(page, pane);

  const edgeLocator = pane.locator(".react-flow__edge");
  const edgeCountBefore = await edgeLocator.count();

  const fromIndex = options?.fromIndex ?? 0;
  const toIndex = options?.toIndex ?? 0;
  const source = pane.getByRole("button", { name: fromBeatName }).nth(fromIndex);
  const target = pane.getByRole("button", { name: toBeatName }).nth(toIndex);
  await expect(source).toBeVisible({ timeout: 15_000 });
  await expect(target).toBeVisible({ timeout: 15_000 });

  const fromHandleId = options?.fromHandle ?? "e";
  const toHandleId = options?.toHandle ?? "w";
  const sourceHandle = source.locator(
    `.react-flow__handle[data-handleid="${fromHandleId}"]`,
  );
  const targetHandle = target.locator(
    `.react-flow__handle[data-handleid="${toHandleId}"]`,
  );
  const nonDefaultAnchors = fromHandleId !== "e" || toHandleId !== "w";
  if (nonDefaultAnchors) {
    await source.click();
    await expect(sourceHandle).toHaveAttribute("data-revealed", "true");
  } else {
    await expect(sourceHandle).toBeVisible();
    await expect(targetHandle).toBeVisible();
    await pane.click({ position: { x: 12, y: 12 } });
  }

  const maxAttempts = 5;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    if (attempt > 0) {
      await fitBeatCanvasView(page, pane);
      await pane.click({ position: { x: 12, y: 12 } });
    }
    await pointerConnectHandles(page, sourceHandle, targetHandle);
    // Wait for this drag's edge to commit before retrying so a late commit cannot
    // be followed by a second drag (which would create edgeCountBefore + 2).
    const committed = await expect(edgeLocator)
      .toHaveCount(edgeCountBefore + 1, { timeout: 2_000 })
      .then(
        () => true,
        () => false,
      );
    if (committed) {
      return;
    }
  }

  await expect(edgeLocator).toHaveCount(edgeCountBefore + 1, {
    timeout: 15_000,
  });
}

export async function backToSceneGraphFromBeatEditor(page: Page) {
  await page.getByRole("link", { name: /back to scene graph/i }).click();
  await expect(page.getByRole("region", { name: /scene workspace/i })).toBeVisible();
}

/** Assert beat row aria-current on scene graph; scene row must not be current. */
export async function expectOutlineBeatCurrentOnSceneGraph(
  page: Page,
  beatLabel: string,
  sceneLabel = "Scene entry",
) {
  const outline = page.getByRole("tree", { name: /outline/i });
  await expect(
    outline.getByRole("button", { name: beatLabel, exact: true }),
  ).toHaveAttribute("aria-current", "true");
  await expect(
    outline.getByRole("button", { name: sceneLabel, exact: true }),
  ).not.toHaveAttribute("aria-current", "true");
}

export async function fillTimerDuration(page: Page, seconds: number) {
  const field = page.getByLabel(/^duration \(seconds\)/i);
  await expect(field).toBeVisible({ timeout: 15_000 });
  await field.fill(String(seconds));
  await field.blur();
}

export async function returnToSceneBeatGraphAfterReload(page: Page) {
  const beatEditor = page.getByRole("region", { name: /beat editor/i });
  if (await beatEditor.isVisible()) {
    await backToSceneGraphFromBeatEditor(page);
    return;
  }
  await expect(page.getByLabel(/scene beat graph/i)).toBeVisible({ timeout: 15_000 });
}