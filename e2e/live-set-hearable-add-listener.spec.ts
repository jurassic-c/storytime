import { expect, test } from "@playwright/test";

import {
  addBeatFromMenu,
  registerFreshAuthor,
  selectCanvasBeatAndOpenEditor,
} from "./auth-helpers";
import { openStoryWorkspace } from "./helpers/seed-story";

test.describe("live set hearable catalog", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("clicking hearable row adds a listener that persists after save and reload", async ({
    page,
  }) => {
    test.setTimeout(120_000);

    await registerFreshAuthor(page);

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

    await page.getByRole("button", { name: /^open$/i }).click();
    await page
      .getByRole("tree", { name: /outline/i })
      .getByRole("button", { name: /scene entry/i })
      .click();
    await page.getByRole("button", { name: /edit beats/i }).click();

    await addBeatFromMenu(page, "liveSet");
    await selectCanvasBeatAndOpenEditor(page, /live set beat/i);

    await page
      .getByRole("button", { name: /add listener for timer finished/i })
      .click();

    await expect(
      page.getByRole("button", { name: /^select listener 1: timer finished$/i }),
    ).toBeVisible();

    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    await saveResponse;

    const latestStory = await page.request.get(`/api/stories/${storyId}`);
    const latestBody = await latestStory.json();
    const beats = latestBody.properties.document.beats as Array<{
      kind: string;
      body?: { listeners?: Array<{ on?: string }> };
    }>;
    const liveSet = beats.find((beat) => beat.kind === "liveSet");
    expect(liveSet?.body?.listeners?.[0]?.on).toBe("timer.completed");

    await page.reload();
    await openStoryWorkspace(page, storyId);
    await page
      .getByRole("tree", { name: /outline/i })
      .getByRole("button", { name: /scene entry/i })
      .click();
    await page.getByRole("button", { name: /edit beats/i }).click();
    await selectCanvasBeatAndOpenEditor(page, /live set beat/i);

    await expect(
      page.getByRole("button", { name: /^select listener 1: timer finished$/i }),
    ).toBeVisible();
    await expect(page.getByLabel(/^event$/i)).toHaveValue("timer.completed");
  });
});