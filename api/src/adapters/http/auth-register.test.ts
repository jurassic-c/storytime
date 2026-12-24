import { describe, expect, it } from "vitest";

import { createHttpApp } from "./app.js";

describe("POST /auth/register HTTP", () => {
  it("sets HttpOnly session cookie and allows GET /me and empty GET /stories", async () => {
    const app = createHttpApp({
      editorOrigin: "http://localhost:5173",
      publicApiPrefix: "/api",
    });

    const registerResponse = await app.request("http://localhost/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "e2e-register@example.com",
        password: "password12",
        confirmPassword: "password12",
        displayName: "Register Test",
      }),
    });

    expect(registerResponse.status).toBe(201);
    const setCookie = registerResponse.headers.get("set-cookie") ?? "";
    expect(setCookie).toMatch(/storytime_session=/);
    expect(setCookie.toLowerCase()).toContain("httponly");
    expect(setCookie).toContain("Path=/");

    const cookieJar = setCookie.split(";")[0] ?? "";

    const meResponse = await app.request("http://localhost/me", {
      headers: { cookie: cookieJar },
    });
    expect(meResponse.status).toBe(200);
    const meBody = await meResponse.json();
    expect(meBody.properties.email).toBe("e2e-register@example.com");
    expect(meBody.class).toEqual(expect.arrayContaining(["user"]));

    const storiesResponse = await app.request("http://localhost/stories", {
      headers: { cookie: cookieJar },
    });
    expect(storiesResponse.status).toBe(200);
    const storiesBody = await storiesResponse.json();
    expect(storiesBody.properties.count).toBe(0);
    expect(
      storiesBody.actions.find(
        (action: { name: string }) => action.name === "createStory",
      ),
    ).toBeTruthy();

    const unsignedMe = await app.request("http://localhost/me");
    expect(unsignedMe.status).toBe(401);
  });

  it("returns 409 for duplicate email", async () => {
    const app = createHttpApp({
      editorOrigin: "http://localhost:5173",
      publicApiPrefix: "/api",
    });

    const body = {
      email: "dup@example.com",
      password: "password12",
      confirmPassword: "password12",
    };

    const first = await app.request("http://localhost/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    expect(first.status).toBe(201);

    const second = await app.request("http://localhost/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    expect(second.status).toBe(409);
    expect(second.headers.get("set-cookie")).toBeNull();
  });
});