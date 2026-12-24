import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import { createStoryViaApi, putStoryDocument } from "./helpers/seed-story";

test.describe("set location edit and delete", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("edit location name and id persists; delete removes from set", async ({ page }) => {
    test.setTimeout(120_000);

    await registerFreshAuthor(page);
    const { storyId, title, document } = await createStoryViaApi(page);
    await putStoryDocument(page, storyId, title, document);

    const doc = document as {
      scenes: Array<{ id: string }>;
    };
    const sceneId = doc.scenes[0]!.id;

    const storyLoad = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await page.goto(`/stories/${storyId}/scenes/${sceneId}/beats`);
    await storyLoad;

    const beatGraphColumn = page.getByRole("complementary", { name: /beat graph/i });
    await beatGraphColumn.getByRole("button", { name: /^create set$/i }).click();
    const setDialog = page.getByRole("dialog", { name: /^create set$/i });
    await setDialog.getByLabel(/^name$/i).fill("Harbor pier");
    await setDialog.getByRole("button", { name: /^create set$/i }).click();

    await expect(page).toHaveURL(new RegExp(`/sets/harbor_pier`));

    await page.getByRole("button", { name: /^create location$/i }).click();
    const locationDialog = page.getByRole("dialog", { name: /^create location$/i });
    await locationDialog.getByLabel(/^name$/i).fill("Pier rail");
    await locationDialog.getByRole("button", { name: /^create location$/i }).click();

    await page.getByRole("link", { name: /^edit pier rail$/i }).click();
    await expect(page).toHaveURL(new RegExp(`/locations/pier_rail`));
    await expect(page.getByRole("link", { name: /back to set/i })).toBeVisible();

    await page.locator("#location-attr-name").fill("North rail");
    await page.locator("#location-attr-id").fill("north_rail");
    await page.locator("#location-attr-id").blur();

    await expect(page).toHaveURL(new RegExp(`/locations/north_rail`), { timeout: 15_000 });

    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
      { timeout: 30_000 },
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    const saved = await saveResponse;
    const savedBody = (await saved.json()) as {
      properties?: {
        document?: { libraries?: { sets?: Array<{ locations?: Array<{ id: string }> }> } };
      };
    };
    const sets = savedBody.properties?.document?.libraries?.sets ?? [];
    const harbor = sets.find((set) => (set as { id?: string }).id === "harbor_pier") as
      | { locations?: Array<{ id: string; name: string }> }
      | undefined;
    expect(harbor?.locations).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: "north_rail", name: "North rail" })]),
    );

    await page.reload();
    const reloadLoad = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await reloadLoad;

    await expect(page).toHaveURL(new RegExp(`/locations/north_rail`));
    await expect(page.getByRole("heading", { level: 2, name: /north rail/i })).toBeVisible();

    await page.getByRole("button", { name: /^delete location$/i }).click();
    const deleteDialog = page.getByRole("alertdialog");
    await deleteDialog.getByRole("button", { name: /^delete location$/i }).click();

    await expect(page).toHaveURL(new RegExp(`/sets/harbor_pier`));
    await expect(page.getByText(/no locations yet/i)).toBeVisible();

    const saveAfterDelete = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    await saveAfterDelete;

    await page.reload();
    const reloadAfterDelete = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await reloadAfterDelete;
    await expect(page.getByText(/no locations yet/i)).toBeVisible();
  });
});