import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";

test.describe("story list states (signed in)", () => {
  test("empty list after sign-in shows empty copy and active session", async ({
    page,
  }) => {
    const storiesResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/stories") &&
        response.request().method() === "GET" &&
        response.ok(),
    );

    await registerFreshAuthor(page);
    const response = await storiesResponse;
    const body = await response.json();
    expect(body.properties.count).toBe(0);

    await expect(page.getByRole("heading", { name: /your stories/i })).toBeVisible();
    await expect(
      page.getByText(/you don’t have any stories yet/i),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /^sign out$/i })).toBeEnabled();
  });

  test("New story stays disabled until the stories collection loads", async ({
    page,
  }) => {
    const email = `e2e-s02b-${Date.now()}@example.com`;

    let releaseStories!: () => void;
    const storiesGate = new Promise<void>((resolve) => {
      releaseStories = resolve;
    });
    await page.route("**/api/stories", async (route) => {
      if (route.request().method() === "GET") {
        // Hold the collection response until the disabled loading state is observed.
        await storiesGate;
      }
      await route.continue();
    });

    await page.goto("/register");
    await page.getByLabel("Display name").fill("S-02b Author");
    await page.getByLabel("Email").fill(email);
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

    await expect(page.getByRole("button", { name: /^new story$/i })).toBeDisabled();
    releaseStories();

    const storiesResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/stories") &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await storiesResponse;

    await expect(page.getByRole("button", { name: /^new story$/i }).first()).toBeEnabled();
    await expect(
      page.getByText(/you don’t have any stories yet/i),
    ).toBeVisible();
  });

  test("list API failure shows Try again without signing out", async ({ page }) => {
    await registerFreshAuthor(page);

    let allowStoriesSuccess = false;
    await page.route("**/api/stories", async (route) => {
      if (route.request().method() !== "GET") {
        await route.continue();
        return;
      }
      if (!allowStoriesSuccess) {
        await route.fulfill({
          status: 500,
          contentType: "text/plain",
          body: "stories unavailable",
        });
        return;
      }
      await route.continue();
    });

    await page.reload();

    await expect(page.getByRole("alert")).toContainText(
      /we couldn’t load your stories right now/i,
    );
    await expect(page.getByRole("button", { name: /^try again$/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /^sign out$/i })).toBeEnabled();

    allowStoriesSuccess = true;
    const retryResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/stories") &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^try again$/i }).click();
    await retryResponse;

    await expect(
      page.getByText(/you don’t have any stories yet/i),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/stories$/);
  });
});