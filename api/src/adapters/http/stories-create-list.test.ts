import { describe, expect, it } from "vitest";

import { createHttpApp } from "./app.js";

async function registerAndGetCookie(app: ReturnType<typeof createHttpApp>) {
  const registerResponse = await app.request("http://localhost/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: `stories-${Math.random()}@example.com`,
      password: "password12",
      confirmPassword: "password12",
    }),
  });
  expect(registerResponse.status).toBe(201);
  return registerResponse.headers.get("set-cookie")?.split(";")[0] ?? "";
}

describe("stories create and list HTTP", () => {
  it("GET /stories returns 401 without session", async () => {
    const app = createHttpApp({
      editorOrigin: "http://localhost:5173",
      publicApiPrefix: "/api",
    });
    const response = await app.request("http://localhost/stories");
    expect(response.status).toBe(401);
  });

  it("POST create returns 201 and GET list includes the new item", async () => {
    const app = createHttpApp({
      editorOrigin: "http://localhost:5173",
      publicApiPrefix: "/api",
    });
    const cookie = await registerAndGetCookie(app);

    const emptyList = await app.request("http://localhost/stories", {
      headers: { cookie },
    });
    expect(emptyList.status).toBe(200);
    const emptyBody = await emptyList.json();
    expect(emptyBody.properties.count).toBe(0);
    expect(
      emptyBody.actions.find(
        (action: { name: string }) => action.name === "createStory",
      ),
    ).toBeTruthy();

    const createResponse = await app.request("http://localhost/stories", {
      method: "POST",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(createResponse.status).toBe(201);
    const created = await createResponse.json();
    expect(created.class).toEqual(expect.arrayContaining(["story"]));
    expect(created.properties.title).toBe("Untitled story");
    expect(created.properties.document.entry.beatId).toBeTruthy();

    const listResponse = await app.request("http://localhost/stories", {
      headers: { cookie },
    });
    const listBody = await listResponse.json();
    expect(listBody.properties.count).toBe(1);
    const items = listBody.properties.items as Array<{ title: string }>;
    expect(items[0]?.title).toBe("Untitled story");
  });
});