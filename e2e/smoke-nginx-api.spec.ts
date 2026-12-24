import { expect, test } from "@playwright/test";

test.describe("nginx same-origin smoke", () => {
  test("GET /api/ through nginx returns lean hypermedia envelope", async ({
    request,
    baseURL,
  }) => {
    const origin = baseURL ?? "http://localhost:8080";
    const response = await request.get(`${origin}/api/`);

    expect(response.ok()).toBe(true);
    const body = await response.json();

    expect(body).toHaveProperty("properties");
    expect(body).toHaveProperty("links");
    expect(body).toHaveProperty("actions");
    expect(body.class).toEqual(expect.arrayContaining(["api"]));
    expect(Array.isArray(body.links)).toBe(true);
    expect(Array.isArray(body.actions)).toBe(true);
  });

  test("editor index is served at / through nginx", async ({ page }) => {
    const response = await page.goto("/");
    expect(response?.ok()).toBe(true);
    await expect(page.getByRole("heading", { name: /sign in/i })).toBeVisible();
  });
});