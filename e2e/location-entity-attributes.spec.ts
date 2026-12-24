import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import { createStoryViaApi, putStoryDocument } from "./helpers/seed-story";

test.describe("location entity attributes", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("add location field definition and value persists after save and reload", async ({
    page,
  }) => {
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

    await page.getByRole("button", { name: /add location field/i }).click();
    await page.getByLabel(/^label/i).fill("Capacity");
    await page.getByLabel(/^machine name/i).fill("capacity");
    await page.getByLabel(/^value type$/i).selectOption("integer");
    await page.getByRole("button", { name: /^add field$/i }).click();
    await page.getByLabel(/^capacity$/i).fill("11");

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
        document?: {
          entityAttributeDefinitions?: { location?: Array<{ machineName: string }> };
          libraries?: {
            sets?: Array<{
              id: string;
              locations?: Array<{
                id: string;
                attributeValues?: Record<string, number>;
              }>;
            }>;
          };
        };
      };
    };
    const savedDoc = savedBody.properties?.document;
    expect(savedDoc?.entityAttributeDefinitions?.location).toEqual(
      expect.arrayContaining([expect.objectContaining({ machineName: "capacity" })]),
    );
    const harbor = savedDoc?.libraries?.sets?.find((set) => set.id === "harbor_pier");
    expect(harbor?.locations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "pier_rail",
          attributeValues: { capacity: 11 },
        }),
      ]),
    );

    await page.reload();
    const reloadLoad = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await reloadLoad;

    await expect(page.getByLabel(/^capacity$/i)).toHaveValue("11");
    await expect(page.getByText(/location fields for all locations/i)).toBeVisible();
  });
});