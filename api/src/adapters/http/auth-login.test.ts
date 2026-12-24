import { describe, expect, it } from "vitest";

import { createHttpApp } from "./app.js";

describe("POST /auth/login and sign-out HTTP", () => {
  it("logs in with seeded-style credentials, exposes signOut on entry, and sign-out clears cookie", async () => {
    const app = createHttpApp({
      editorOrigin: "http://localhost:5173",
      publicApiPrefix: "/api",
    });

    const registerResponse = await app.request("http://localhost/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "bootstrap@storytime.local",
        password: "changeme-dev-only",
        confirmPassword: "changeme-dev-only",
        displayName: "Bootstrap Admin",
      }),
    });
    expect(registerResponse.status).toBe(201);

    const loginResponse = await app.request("http://localhost/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "bootstrap@storytime.local",
        password: "changeme-dev-only",
      }),
    });

    expect(loginResponse.status).toBe(200);
    const loginSetCookie = loginResponse.headers.get("set-cookie") ?? "";
    expect(loginSetCookie).toMatch(/storytime_session=/);
    expect(loginSetCookie.toLowerCase()).toContain("httponly");

    const loginBody = await loginResponse.json();
    expect(loginBody.properties.authenticated).toBe(true);
    const signOutAction = loginBody.actions.find(
      (action: { name: string }) => action.name === "signOut",
    );
    expect(signOutAction?.href).toBe("/api/auth/sign-out");

    const cookieJar = loginSetCookie.split(";")[0] ?? "";

    const meResponse = await app.request("http://localhost/me", {
      headers: { cookie: cookieJar },
    });
    expect(meResponse.status).toBe(200);

    const signOutResponse = await app.request("http://localhost/auth/sign-out", {
      method: "POST",
      headers: { cookie: cookieJar },
    });
    expect(signOutResponse.status).toBe(200);
    const clearCookie = signOutResponse.headers.get("set-cookie") ?? "";
    expect(clearCookie).toMatch(/storytime_session=;/);
    expect(clearCookie).toMatch(/Max-Age=0/i);

    const unsignedMe = await app.request("http://localhost/me", {
      headers: { cookie: cookieJar },
    });
    expect(unsignedMe.status).toBe(401);
  });

  it("returns 401 without Set-Cookie for invalid login", async () => {
    const app = createHttpApp({
      editorOrigin: "http://localhost:5173",
      publicApiPrefix: "/api",
    });

    const response = await app.request("http://localhost/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "nobody@storytime.local",
        password: "wrongpass1",
      }),
    });

    expect(response.status).toBe(401);
    expect(response.headers.get("set-cookie")).toBeNull();
  });
});