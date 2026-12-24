import { describe, expect, it } from "vitest";

import type { Clock } from "../../domain/ports/clock.js";
import { createHttpApp } from "./app.js";

class MutableClock implements Clock {
  constructor(private current: Date) {}

  now(): Date {
    return this.current;
  }

  advanceMs(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
}

describe("expired BFF session over HTTP", () => {
  it("returns 401 on protected routes and sessionExpired on entry when cookie is past TTL", async () => {
    const clock = new MutableClock(new Date("2026-01-01T12:00:00.000Z"));
    const sessionTtlSeconds = 604_800;
    const app = createHttpApp({
      editorOrigin: "http://localhost:5173",
      publicApiPrefix: "/api",
      sessionTtlSeconds,
      clock,
    });

    const registerResponse = await app.request("http://localhost/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "expired@storytime.local",
        password: "password1234",
        confirmPassword: "password1234",
      }),
    });
    expect(registerResponse.status).toBe(201);
    const cookieJar = (registerResponse.headers.get("set-cookie") ?? "").split(";")[0] ?? "";

    clock.advanceMs(sessionTtlSeconds * 1000 + 1);

    const meResponse = await app.request("http://localhost/me", {
      headers: { cookie: cookieJar },
    });
    expect(meResponse.status).toBe(401);

    const entryResponse = await app.request("http://localhost/", {
      headers: { cookie: cookieJar },
    });
    expect(entryResponse.status).toBe(200);
    const entryBody = await entryResponse.json();
    expect(entryBody.properties.authenticated).toBe(false);
    expect(entryBody.properties.sessionExpired).toBe(true);
  });
});