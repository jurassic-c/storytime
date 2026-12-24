import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import {
  createStoryViaApi,
  putStoryDocument,
  seedTwoSceneSetAssignmentGap,
} from "./helpers/seed-story";

test.describe("story sets validation focus", () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test("validation issue navigates to failing scene and opens Sets", async ({ page }) => {
    test.setTimeout(120_000);

    await registerFreshAuthor(page);

    const { storyId, title, document } = await createStoryViaApi(page);
    const { document: seeded, sceneOneId, sceneTwoId } =
      seedTwoSceneSetAssignmentGap(document);
    await putStoryDocument(page, storyId, title, seeded);

    const storyLoad = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok() &&
        !response.url().includes("/validation"),
    );
    await page.goto(`/stories/${storyId}/scenes/${sceneOneId}/beats`);
    await storyLoad;

    const validationIssue = page.getByRole("button", {
      name: /error — scene 2 — add at least one attached set/i,
    });
    await expect(validationIssue).toBeVisible();
    await validationIssue.click();

    await expect(page).toHaveURL(new RegExp(`/scenes/${sceneTwoId}/beats`));
    const setsDetails = page.locator("details").filter({ hasText: /^Sets/ });
    await expect(setsDetails).toHaveAttribute("open", "");
    await expect(page.getByRole("button", { name: /^create set$/i })).toBeVisible();
  });
});