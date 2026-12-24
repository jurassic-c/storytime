import { expect, test } from "@playwright/test";

import {
  openBeatEditorFromToolbar,
  registerFreshAuthor,
} from "./auth-helpers";
import { seedOpenStory } from "./helpers/seed-story";

async function openNarrationBeatEditorFromSceneGraph(page: import("@playwright/test").Page) {
  await seedOpenStory(page);

  await expect(page.getByRole("region", { name: /story workspace/i })).toBeVisible();

  await page.getByRole("button", { name: /^outline$/i }).click();
  await page
    .getByRole("tree", { name: /outline/i })
    .getByRole("button", { name: /scene entry/i })
    .click();

  const sceneAccordion = page.locator("details").filter({ hasText: /^Scene —/i });
  await sceneAccordion.locator("summary").click();
  await page.getByRole("button", { name: /edit beats/i }).click();
  await expect(page.getByLabel(/scene beat graph/i)).toBeVisible({ timeout: 15_000 });

  await openBeatEditorFromToolbar(page);
  await expect(page.getByRole("region", { name: /beat editor/i })).toBeVisible();
}

for (const width of [375, 1023]) {
  test.describe(`beat editor stacked layout at ${width}px`, () => {
    test.use({ viewport: { width, height: 800 } });

    test("sticky back, in-flow Outline, collapsed narration side accordions (Characters, Emitted)", async ({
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

      await openNarrationBeatEditorFromSceneGraph(page);

      const beatEditor = page.getByRole("region", { name: /beat editor/i });
      await expect(
        beatEditor.getByRole("link", { name: /back to scene graph/i }),
      ).toBeVisible();

      const outlineButton = beatEditor.getByRole("button", { name: /^outline$/i });
      await expect(outlineButton).toBeVisible();
      await expect(outlineButton).not.toHaveCSS("position", "fixed");

      const fixedOutlineFab = page.locator("button.fixed").filter({ hasText: /^Outline$/ });
      await expect(fixedOutlineFab).toHaveCount(0);

      const attachmentsAccordion = beatEditor
        .locator("details")
        .filter({ has: page.getByText("Attachments", { exact: true }) });
      const reactionsAccordion = beatEditor
        .locator("details")
        .filter({ has: page.getByText("Reactions", { exact: true }) });
      await expect(attachmentsAccordion).toHaveCount(0);
      await expect(reactionsAccordion).toHaveCount(0);

      const charactersAccordion = beatEditor
        .locator("details")
        .filter({ has: page.getByText(/^Characters$/i) });
      await expect(charactersAccordion).toBeVisible();
      await expect(charactersAccordion).not.toHaveAttribute("open");

      await expect(
        beatEditor.getByRole("checkbox", { name: /show continue button/i }),
      ).toBeVisible();
      await expect(
        beatEditor.getByRole("checkbox", { name: /show continue button/i }),
      ).not.toBeChecked();

      const emittedAccordion = beatEditor
        .locator("details")
        .filter({ has: page.getByText("Emitted by this beat", { exact: true }) });
      await expect(emittedAccordion).toBeVisible();
      await expect(emittedAccordion).not.toHaveAttribute("open");

      await outlineButton.click();
      await expect(page.getByRole("tree", { name: /outline/i })).toBeVisible({
        timeout: 10_000,
      });
    });
  });
}