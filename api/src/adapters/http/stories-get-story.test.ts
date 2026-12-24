import { describe, expect, it } from "vitest";

import { createHttpApp } from "./app.js";

async function registerAndGetCookie(
  app: ReturnType<typeof createHttpApp>,
  emailSuffix: string,
) {
  const registerResponse = await app.request("http://localhost/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: `get-story-${emailSuffix}@example.com`,
      password: "password12",
      confirmPassword: "password12",
    }),
  });
  expect(registerResponse.status).toBe(201);
  return registerResponse.headers.get("set-cookie")?.split(";")[0] ?? "";
}

describe("GET /stories/:storyId", () => {
  it("returns 401 without session", async () => {
    const app = createHttpApp({
      editorOrigin: "http://localhost:5173",
      publicApiPrefix: "/api",
    });
    const response = await app.request("http://localhost/stories/story-1");
    expect(response.status).toBe(401);
  });

  it("returns story resource for owner with seeded document", async () => {
    const app = createHttpApp({
      editorOrigin: "http://localhost:5173",
      publicApiPrefix: "/api",
    });
    const cookie = await registerAndGetCookie(app, "owner");

    const createResponse = await app.request("http://localhost/stories", {
      method: "POST",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const created = await createResponse.json();
    const storyId = created.properties.id as string;

    const getResponse = await app.request(`http://localhost/stories/${storyId}`, {
      headers: { cookie },
    });
    expect(getResponse.status).toBe(200);
    const body = await getResponse.json();
    expect(body.class).toEqual(expect.arrayContaining(["story"]));
    expect(body.properties.title).toBe("Untitled story");
    expect(body.properties.document.scenes[0].name).toBe("Scene entry");
    expect(
      body.actions.find((action: { name: string }) => action.name === "openStory"),
    ).toBeTruthy();
  });

  it("returns 403 when another account owns the story", async () => {
    const app = createHttpApp({
      editorOrigin: "http://localhost:5173",
      publicApiPrefix: "/api",
    });
    const ownerCookie = await registerAndGetCookie(app, "a");
    const otherCookie = await registerAndGetCookie(app, "b");

    const createResponse = await app.request("http://localhost/stories", {
      method: "POST",
      headers: { cookie: ownerCookie, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const created = await createResponse.json();
    const storyId = created.properties.id as string;

    const getResponse = await app.request(`http://localhost/stories/${storyId}`, {
      headers: { cookie: otherCookie },
    });
    expect(getResponse.status).toBe(403);
  });
});