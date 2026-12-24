import { expect, test } from "@playwright/test";

test.describe("unsigned auth gate", () => {
  test("GET /api/ exposes login and register with /api hrefs", async ({
    request,
    baseURL,
  }) => {
    const origin = baseURL ?? "http://localhost:8080";
    const response = await request.get(`${origin}/api/`);
    expect(response.ok()).toBe(true);
    const body = await response.json();

    const login = body.actions.find(
      (action: { name: string }) => action.name === "login",
    );
    const register = body.actions.find(
      (action: { name: string }) => action.name === "register",
    );
    expect(login?.href).toMatch(/^\/api\//);
    expect(register?.href).toMatch(/^\/api\//);
  });

  test("unsigned / shows sign-in gate without React Flow", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("main.gate-page")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("heading", { name: /sign in/i })).toBeVisible();
    await expect(page.locator(".react-flow")).toHaveCount(0);
  });

  test("unsigned /stories shows sign-in gate", async ({ page }) => {
    await page.goto("/stories");
    await expect(page.locator("main.gate-page")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("heading", { name: /sign in/i })).toBeVisible();
    await expect(page.locator(".react-flow")).toHaveCount(0);
  });
});