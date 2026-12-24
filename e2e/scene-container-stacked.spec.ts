import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import { seedOpenStory } from "./helpers/seed-story";

async function openSceneBeatGraphFromStoryStack(page: import("@playwright/test").Page) {
  await seedOpenStory(page);

  await expect(page.getByRole("region", { name: /story workspace/i })).toBeVisible();

  await page.getByRole("button", { name: /^outline$/i }).click();
  await page
    .getByRole("tree", { name: /outline/i })
    .getByRole("button", { name: /scene entry/i })
    .click();
  await expect(page.getByRole("tree", { name: /outline/i })).toHaveCount(0);

  const sceneAccordion = page.locator("details").filter({ hasText: /^Scene —/i });
  await sceneAccordion.locator("summary").click();
  await page.getByRole("button", { name: /edit beats/i }).click();
  await expect(page.getByLabel(/scene beat graph/i)).toBeVisible({ timeout: 15_000 });
}

for (const width of [375, 1023]) {
  test.describe(`scene workspace stacked layout at ${width}px`, () => {
    test.use({ viewport: { width, height: 800 } });

    test("graph first, Highlighted beat accordion, no inspector on beat select", async ({
      page,
    }) => {
      test.setTimeout(60_000);
      const initialList = page.waitForResponse(
        (response) =>
          response.url().includes("/api/stories") &&
          response.request().method() === "GET" &&
          response.ok(),
      );
      await registerFreshAuthor(page);
      await initialList;

      await openSceneBeatGraphFromStoryStack(page);

      await expect(page.getByRole("button", { name: /^outline$/i })).toBeVisible();
      await expect(page.getByRole("dialog", { name: /inspector/i })).toBeHidden();
      const beatAccordion = page.locator("details").filter({ hasText: /highlighted beat —/i });
      await expect(beatAccordion).toBeVisible();
      await expect(beatAccordion).not.toHaveAttribute("open");

      await page.getByRole("button", { name: /^outline$/i }).click();
      await page
        .getByRole("tree", { name: /outline/i })
        .getByRole("button", { name: /entry beat/i })
        .click();
      await expect(page.getByRole("dialog", { name: /inspector/i })).toBeHidden();
    });
  });
}
test.describe("scene workspace stacked layout on a short landscape viewport", () => {
  test.use({ viewport: { width: 844, height: 390 } });

  test("accordions below the canvas stay reachable by scrolling", async ({ page }) => {
    test.setTimeout(60_000);
    await registerFreshAuthor(page);
    const storyId = await seedOpenStory(page);
    const story = await (await page.request.get(`/api/stories/${storyId}`)).json();
    const sceneId = story.properties.document.scenes[0].id as string;
    await page.goto(`/stories/${storyId}/scenes/${sceneId}/beats`);
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible({ timeout: 15_000 });

    const beatAccordion = page.locator("details").filter({ hasText: /highlighted beat —/i });
    const summary = beatAccordion.locator("summary");
    await summary.scrollIntoViewIfNeeded();
    await summary.click();
    await expect(beatAccordion).toHaveAttribute("open", "");
  });
});
