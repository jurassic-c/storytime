import { expect, test } from "@playwright/test";

const BOOTSTRAP_EMAIL =
  process.env.BOOTSTRAP_USER_EMAIL ?? "admin@storytime.local";
const BOOTSTRAP_PASSWORD =
  process.env.BOOTSTRAP_USER_PASSWORD ?? "changeme-dev-only";
const BOOTSTRAP_DISPLAY_NAME =
  process.env.BOOTSTRAP_USER_DISPLAY_NAME ?? "Storytime Admin";

test.describe("seed sign-in and sign-out", () => {
  test("bootstrap credentials sign in, then sign out returns to gate", async ({
    page,
  }) => {
    await page.goto("/sign-in");

    await expect(page).toHaveTitle(/sign in — storytime editor/i);
    await expect(page.getByRole("heading", { name: /^sign in$/i })).toBeVisible();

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
    await expect(page.getByText(BOOTSTRAP_DISPLAY_NAME)).toBeVisible();

    const signOutResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/auth/sign-out") &&
        response.request().method() === "POST" &&
        response.ok(),
    );

    await page.getByRole("button", { name: /^sign out$/i }).click();
    await signOutResponse;

    await expect(page).toHaveURL(/\/sign-in$/);
    await expect(page.getByRole("heading", { name: /^sign in$/i })).toBeVisible();
    await expect(page.locator(".react-flow")).toHaveCount(0);
  });
});