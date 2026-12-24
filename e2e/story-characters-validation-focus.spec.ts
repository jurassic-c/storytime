import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import {
  createStoryViaApi,
  putStoryDocument,
  seedTwoSceneCharacterOrphanGap,
} from "./helpers/seed-story";

test.describe("story characters validation focus", () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test("validation issue navigates to failing scene and opens Characters", async ({ page }) => {
    test.setTimeout(120_000);

    await registerFreshAuthor(page);

    const { storyId, title, document } = await createStoryViaApi(page);
    const { document: seeded, sceneOneId, sceneTwoId } =
      seedTwoSceneCharacterOrphanGap(document);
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
      name: /error — scene 2 — attached character missing_hero is missing from the story library/i,
    });
    await expect(validationIssue).toBeVisible();
    await validationIssue.click();

    await expect(page).toHaveURL(new RegExp(`/scenes/${sceneTwoId}/beats`));
    const charactersDetails = page
      .locator("details")
      .filter({ hasText: /^Characters/ });
    await expect(charactersDetails).toHaveAttribute("open", "");
    await expect(page.getByText("missing_hero", { exact: true })).toBeVisible();
    await expect(page.getByText(/missing from library/i)).toBeVisible();
  });
});