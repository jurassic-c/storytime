import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import {
  createStoryViaApi,
  putStoryDocument,
  seedSlotWithoutPresenceWarning,
} from "./helpers/seed-story";

test.describe("set locations validation focus", () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test("SLOT_WITHOUT_PRESENCE navigates to Characters with set context", async ({ page }) => {
    test.setTimeout(120_000);

    await registerFreshAuthor(page);

    const { storyId, title, document } = await createStoryViaApi(page);
    const { document: seeded, sceneId, setId, characterId } =
      seedSlotWithoutPresenceWarning(document);
    await putStoryDocument(page, storyId, title, seeded);

    const storyLoad = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok() &&
        !response.url().includes("/validation"),
    );
    await page.goto(`/stories/${storyId}/scenes/${sceneId}/beats`);
    await storyLoad;

    const validationIssue = page.getByRole("button", {
      name: /warning — .*location.*without present on set/i,
    });
    await expect(validationIssue).toBeVisible();
    await validationIssue.click();

    await expect(page).toHaveURL(new RegExp(`/scenes/${sceneId}/beats`));
    const charactersDetails = page
      .locator("details")
      .filter({ hasText: /^Characters/ });
    await expect(charactersDetails).toHaveAttribute("open", "");

    const setContext = page.getByLabel(/set context/i);
    await expect(setContext).toHaveValue(setId);
    await expect(page.getByLabel(/location on this set/i).first()).toBeVisible();
    await expect(page.getByText(characterId, { exact: true })).toBeVisible();
  });
});