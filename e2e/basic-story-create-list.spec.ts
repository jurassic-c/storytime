import { expect, test } from "@playwright/test";

import { registerFreshAuthor } from "./auth-helpers";

test.describe("basic story create and list", () => {
  test("signed-in author can create a story and see it on the list", async ({
    page,
  }) => {
    const initialList = page.waitForResponse(
      (response) =>
        response.url().includes("/api/stories") &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await registerFreshAuthor(page);
    await initialList;
    await expect(
      page.getByText(/you don’t have any stories yet/i),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /^new story$/i }).first()).toBeEnabled();

    const createResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/stories") &&
        response.request().method() === "POST" &&
        response.status() === 201,
    );
    const refreshList = page.waitForResponse(
      (response) =>
        response.url().includes("/api/stories") &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await page.getByRole("button", { name: /^new story$/i }).first().click();
    await createResponse;
    await refreshList;

    await expect(page.getByText("Untitled story")).toBeVisible();
    await expect(page).toHaveURL(/\/stories$/);
    await page.reload();
    await expect(page.getByText("Untitled story")).toBeVisible();
  });
});