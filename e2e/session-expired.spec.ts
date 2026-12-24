import { expect, test } from "@playwright/test";

const BOOTSTRAP_EMAIL =
  process.env.BOOTSTRAP_USER_EMAIL ?? "admin@storytime.local";
const BOOTSTRAP_PASSWORD =
  process.env.BOOTSTRAP_USER_PASSWORD ?? "changeme-dev-only";

const SESSION_TTL_SECONDS = Number(process.env.SESSION_TTL_SECONDS ?? "604800");

test.describe("session expiry recovery", () => {
  test("expired session returns to sign-in with session expired messaging", async ({
    page,
  }) => {
    test.skip(
      SESSION_TTL_SECONDS > 60,
      "Requires SESSION_TTL_SECONDS <= 60 (e2e.sh second pass or session-expired filter)",
    );
    await page.goto("/sign-in");
    await page.getByLabel("Email").fill(BOOTSTRAP_EMAIL);
    await page.getByLabel("Password", { exact: true }).fill(BOOTSTRAP_PASSWORD);

    const loginResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/auth/login") &&
        response.request().method() === "POST" &&
        response.ok(),
    );

    await page.getByRole("button", { name: /^sign in$/i }).click();
    await loginResponse;
    await expect(page).toHaveURL(/\/stories$/);

    // Session expiry is wall-clock TTL; the suite uses SESSION_TTL_SECONDS=3 so this wait stays short.
    await page.waitForTimeout((SESSION_TTL_SECONDS + 2) * 1000);

    await page.reload();

    await expect(page).toHaveURL(/\/sign-in\?expired=1$/);
    await expect(page.getByRole("status")).toContainText(
      "Your session expired. Sign in again to continue working on your stories.",
    );
    await expect(page.locator(".react-flow")).toHaveCount(0);
  });
});