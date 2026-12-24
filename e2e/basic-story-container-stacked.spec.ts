import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";
import { seedOpenStory } from "./helpers/seed-story";

for (const width of [375, 1023]) {
  test.describe(`story workspace stacked layout at ${width}px`, () => {
    test.use({ viewport: { width, height: 800 } });

    test("outline FAB, graph, and collapsed Scene accordion with fields", async ({ page }) => {
      await registerFreshAuthor(page);
      await seedOpenStory(page);

      await expect(page.getByRole("region", { name: /story workspace/i })).toBeVisible();
      await expect(page.getByRole("tree", { name: /outline/i })).toHaveCount(0);

      const outlineFab = page.getByRole("button", { name: /^outline$/i });
      await expect(outlineFab).toBeVisible();
      await outlineFab.click();
      await expect(page.getByRole("tree", { name: /outline/i })).toBeVisible();

      await page.getByRole("button", { name: /^close outline$/i }).click();
      await expect(page.getByRole("tree", { name: /outline/i })).toHaveCount(0);

      const sceneAccordion = page.locator("details").filter({ hasText: /^Scene —/i });
      await expect(sceneAccordion).toBeVisible();
      await expect(sceneAccordion).not.toHaveAttribute("open");

      await sceneAccordion.locator("summary").click();
      const attributesAccordion = page.locator("details").filter({ hasText: /^Attributes —/i });
      await expect(attributesAccordion).toBeVisible();
      await attributesAccordion.locator("summary").click();
      await expect(page.getByLabel(/^name/i)).toBeVisible();
      await expect(page.getByRole("button", { name: /edit beats/i })).toBeVisible();
      await expect(page.getByText(/opens the scene beat graph for this scene/i)).toBeVisible();
    });
  });
}