import { expect, type Locator, type Page } from "@playwright/test";

import { seedReferenceCrossSceneStory } from "./seed-story";

export async function buildReferenceCrossSceneStory(page: Page): Promise<string> {
  return seedReferenceCrossSceneStory(page, { durationMs: 300 });
}

export async function continueFromEntryNarration(dialog: Locator): Promise<void> {
  await expect(dialog.getByText(/the bridge is watched tonight/i)).toBeVisible();
  const continueButton = dialog.getByRole("button", { name: /^continue$/i });
  await expect(continueButton).toHaveCount(1);
  await continueButton.click();
}