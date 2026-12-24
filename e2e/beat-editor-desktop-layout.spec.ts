import { expect, test } from "@playwright/test";

import {
  openBeatEditorFromToolbar,
  registerFreshAuthor,
} from "./auth-helpers";

test.describe("beat editor desktop layout", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("outline and beat editor share a horizontal band at lg width", async ({ page }) => {
    test.setTimeout(60_000);

    const initialList = page.waitForResponse(
      (response) =>
        response.url().includes("/api/stories") &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await registerFreshAuthor(page);
    await initialList;

    await page.getByRole("button", { name: /^new story$/i }).first().click();
    await page.getByRole("button", { name: /^open$/i }).click();
    await page.getByRole("button", { name: /edit beats/i }).click();
    await expect(page.getByLabel(/scene beat graph/i)).toBeVisible({ timeout: 15_000 });

    await openBeatEditorFromToolbar(page);

    const geometry = await page.evaluate(() => {
      const outline = document.querySelector(".w-64.shrink-0.border-r");
      const beatEditor = document.querySelector('[aria-label="Beat editor"]');
      if (!outline || !beatEditor) {
        return null;
      }
      const outlineRect = outline.getBoundingClientRect();
      const beatRect = beatEditor.getBoundingClientRect();
      return {
        outlineRight: outlineRect.right,
        outlineBottom: outlineRect.bottom,
        beatLeft: beatRect.left,
        beatTop: beatRect.top,
      };
    });

    expect(geometry).not.toBeNull();
    expect(geometry!.beatLeft).toBeGreaterThan(geometry!.outlineRight - 1);
    expect(geometry!.beatTop).toBeLessThan(geometry!.outlineBottom);
  });
});