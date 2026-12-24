import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import { openStoryWorkspace, putStoryDocument, seedOpenStory } from "./helpers/seed-story";

test.describe("scene custom fields save reload", () => {
  test.beforeEach(async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1280, height: 720 });
    await registerFreshAuthor(page);
  });

  test("adds scene field, sets value, and persists after reload", async ({ page }) => {
    const storyId = await seedOpenStory(page);

    await page.getByRole("button", { name: /add scene field/i }).click();
    await page.getByLabel(/^label$/i).fill("Ambient mood");
    await page.getByRole("button", { name: /add field/i }).click();

    const moodField = page.getByLabel(/^ambient mood$/i);
    await expect(moodField).toBeVisible();
    await moodField.fill("misty");

    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/stories/${storyId}`) &&
        response.request().method() === "PUT" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^save$/i }).click();
    await saveResponse;

    await page.reload();
    await expect(page.getByRole("region", { name: /story workspace/i })).toBeVisible();
    await expect(page.getByLabel(/^ambient mood$/i)).toHaveValue("misty");

    const meResponse = await page.request.get(`/api/stories/${storyId}`);
    const body = await meResponse.json();
    const document = body.properties.document as {
      entityAttributeDefinitions?: { scene?: Array<{ machineName: string }> };
      scenes?: Array<{ attributeValues?: Record<string, string> }>;
    };
    expect(document.entityAttributeDefinitions?.scene?.some((d) => d.machineName === "ambient_mood")).toBe(
      true,
    );
    expect(document.scenes?.[0]?.attributeValues?.ambient_mood).toBe("misty");
  });
});