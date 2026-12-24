import { expect, test } from "@playwright/test";

/**
 * End-to-end regression for the default login suite on the nginx origin:
 * register → signed-in stories → sign-out → unsigned gate.
 */
test.describe("login journey regression", () => {
  test("register, stories shell, sign-out, and gate", async ({ page }) => {
    const unique = `journey-${Date.now()}@example.com`;
    const displayName = "Journey Author";
    const password = "password12";

    await page.goto("/register");
    await page.getByLabel("Display name").fill(displayName);
    await page.getByLabel("Email").fill(unique);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByLabel("Confirm password").fill(password);

    const registerResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/auth/register") &&
        response.request().method() === "POST" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /create account/i }).click();
    await registerResponse;

    await expect(page).toHaveURL(/\/stories$/);
    await expect(page.getByText(displayName)).toBeVisible();
    await expect(page.locator(".react-flow")).toHaveCount(0);

    const signOutResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/auth/sign-out") &&
        response.request().method() === "POST" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /sign out/i }).click();
    await signOutResponse;

    await expect(page.getByRole("heading", { name: /^sign in$/i })).toBeVisible();
    await expect(page.locator(".react-flow")).toHaveCount(0);

    await page.goto("/stories");
    await expect(page.getByRole("heading", { name: /^sign in$/i })).toBeVisible();
  });
});
