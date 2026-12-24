import { expect, test } from "@playwright/test";

test.describe("register happy path", () => {
  test("registers via SPA and lands on empty stories with identity", async ({
    page,
  }) => {
    const unique = `${Date.now()}@example.com`;
    await page.goto("/register");

    await expect(
      page.getByRole("heading", { name: /create your account/i }),
    ).toBeVisible();

    await page.getByLabel("Display name").fill("Playwright Author");
    await page.getByLabel("Email").fill(unique);
    await page.getByLabel("Password", { exact: true }).fill("password12");
    await page.getByLabel("Confirm password").fill("password12");

    const registerResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/auth/register") &&
        response.request().method() === "POST" &&
        response.ok(),
    );

    await page.getByRole("button", { name: /create account/i }).click();
    await registerResponse;

    await expect(page).toHaveURL(/\/stories$/);
    await expect(page.getByRole("heading", { name: /your stories/i })).toBeVisible();
    await expect(page.getByText("Playwright Author")).toBeVisible();
    await expect(
      page.getByText(/you don’t have any stories yet/i),
    ).toBeVisible();
    await expect(page.locator(".react-flow")).toHaveCount(0);
  });

  test("unsigned visitor still cannot see stories content", async ({ page }) => {
    await page.goto("/stories");
    await expect(page.getByRole("heading", { name: /sign in/i })).toBeVisible();
    await expect(page.locator(".react-flow")).toHaveCount(0);
  });
});