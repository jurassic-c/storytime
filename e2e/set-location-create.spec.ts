import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import { createStoryViaApi, putStoryDocument } from "./helpers/seed-story";

test.describe("set location create", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("create location on set persists after save and reload", async ({ page }) => {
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

    await expect(
      page.getByRole("list", { name: /locations on harbor pier/i }),
    ).toContainText("Pier rail");
    await expect(page.getByText("pier_rail")).toBeVisible();

    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    const saved = await saveResponse;
    const savedBody = (await saved.json()) as {
      properties?: { document?: { libraries?: { sets?: Array<{ locations?: unknown[] }> } } };
    };
    const sets = savedBody.properties?.document?.libraries?.sets ?? [];
    const harbor = sets.find((set) => (set as { id?: string }).id === "harbor_pier") as
      | { locations?: Array<{ id: string; name: string }> }
      | undefined;
    expect(harbor?.locations).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: "pier_rail", name: "Pier rail" })]),
    );

    await page.reload();
    const reloadLoad = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await reloadLoad;

    await expect(
      page.getByRole("list", { name: /locations on harbor pier/i }),
    ).toContainText("Pier rail");
  });
});