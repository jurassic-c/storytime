import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";

test.describe("basic story create and open failures", () => {
  test("failed create shows grouped alert with Try again", async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 1280, height: 720 });
    const initialList = page.waitForResponse(
      (response) =>
        response.url().includes("/api/stories") &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await registerFreshAuthor(page);
    await initialList;

    await page.route("**/api/stories", async (route) => {
      if (route.request().method() === "POST") {
        await route.fulfill({ status: 500, body: "error" });
        return;
      }
      await route.continue();
    });

    await page.getByRole("button", { name: /^new story$/i }).first().click();

    await expect(page.getByRole("alert")).toContainText(
      /couldn’t create a story right now/i,
    );
    await expect(page.getByRole("button", { name: /^try again$/i })).toBeVisible();
  });

  test("missing story redirects to list with S-05c copy", async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 1280, height: 720 });
    const initialList = page.waitForResponse(
      (response) =>
        response.url().includes("/api/stories") &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await registerFreshAuthor(page);
    await initialList;
    await expect(page.getByRole("heading", { name: /your stories/i })).toBeVisible();

    await page.route("**/api/stories/nonexistent-story-id-phase-08", async (route) => {
      if (route.request().method() === "GET") {
        await route.fulfill({ status: 404, body: "" });
        return;
      }
      await route.continue();
    });

    await page.goto("/stories/nonexistent-story-id-phase-08");
    await page.waitForResponse(
      (response) => response.url().includes("/api/me") && response.ok(),
      { timeout: 30_000 },
    );
    await expect(page).toHaveURL(/\/stories\/?$/, { timeout: 30_000 });
    await expect(page.getByRole("alert")).toContainText(/isn’t available/i);
    await expect(
      page.getByRole("button", { name: /back to your stories/i }),
    ).toBeVisible();
  });
});