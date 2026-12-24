import { expect, test } from "@playwright/test";

const BOOTSTRAP_EMAIL =
  process.env.BOOTSTRAP_USER_EMAIL ?? "admin@storytime.local";

test.describe("auth error UX", () => {
  test("wrong-password sign-in shows generic alert copy", async ({ page }) => {
    await page.goto("/sign-in");

    await page.getByLabel("Email").fill(BOOTSTRAP_EMAIL);
    await page.getByLabel("Password", { exact: true }).fill("wrong-password-xyz");

    const loginResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/auth/login") &&
        response.request().method() === "POST",
    );

    await page.getByRole("button", { name: /^sign in$/i }).click();
    const response = await loginResponse;
    expect(response.status()).toBe(401);

    await expect(page).toHaveURL(/\/sign-in$/);
    await expect(page.getByRole("alert")).toContainText(
      "Email or password didn’t match. Check your details and try again.",
    );
    await expect(page.getByLabel("Password", { exact: true })).not.toHaveAttribute(
      "aria-invalid",
    );

    const cookies = await page.context().cookies();
    const sessionCookie = cookies.find((c) => c.name === "storytime_session");
    expect(sessionCookie).toBeUndefined();
  });

  test("duplicate register shows email-taken path with Sign in link", async ({
    page,
  }) => {
    const unique = `dup-${Date.now()}@example.com`;
    await page.goto("/register");

    await page.getByLabel("Email").fill(unique);
    await page.getByLabel("Password", { exact: true }).fill("password12");
    await page.getByLabel("Confirm password").fill("password12");

    const firstRegister = page.waitForResponse(
      (response) =>
        response.url().includes("/api/auth/register") &&
        response.request().method() === "POST" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /create account/i }).click();
    await firstRegister;

    await page.goto("/register");
    await page.getByLabel("Email").fill(unique);
    await page.getByLabel("Password", { exact: true }).fill("password12");
    await page.getByLabel("Confirm password").fill("password12");

    const duplicateRegister = page.waitForResponse(
      (response) =>
        response.url().includes("/api/auth/register") &&
        response.request().method() === "POST" &&
        response.status() === 409,
    );
    await page.getByRole("button", { name: /create account/i }).click();
    await duplicateRegister;

    await expect(page).toHaveURL(/\/register$/);
    const emailTakenMessage = page.locator("#register-email-error");
    await expect(emailTakenMessage).toContainText(
      /an account with this email already exists/i,
    );
    await expect(
      emailTakenMessage.getByRole("link", { name: /^sign in$/i }),
    ).toBeVisible();
  });
});