import { describe, expect, it } from "vitest";

import { createHttpApp } from "./app.js";

describe("API entry / health hypermedia", () => {
  it("GET / returns unsigned lean document with login and register actions", async () => {
    const app = createHttpApp({
      editorOrigin: "http://localhost:5173",
      publicApiPrefix: "/api",
    });
    const response = await app.request("http://localhost/");
    expect(response.status).toBe(200);
    const body = await response.json();

    expect(body).toMatchObject({
      class: expect.arrayContaining(["api"]),
      properties: { authenticated: false },
    });
    expect(body).toHaveProperty("properties");
    expect(body).toHaveProperty("links");
    expect(body).toHaveProperty("actions");

    const login = body.actions.find(
      (action: { name: string }) => action.name === "login",
    );
    const register = body.actions.find(
      (action: { name: string }) => action.name === "register",
    );
    expect(login?.href).toMatch(/^\/api\//);
    expect(register?.href).toMatch(/^\/api\//);

    const self = body.links.find((link: { rel: string[] }) =>
      link.rel.includes("self"),
    );
    expect(self?.href).toBe("/api/");
  });

  it("GET /health returns lean document with prefixed health link", async () => {
    const app = createHttpApp({
      editorOrigin: "http://localhost:5173",
      publicApiPrefix: "/api",
    });
    const response = await app.request("http://localhost/health");
    expect(response.status).toBe(200);
    const body = await response.json();

    expect(body.class).toEqual(expect.arrayContaining(["health"]));
    expect(body.properties).toMatchObject({ status: "ok" });
    const self = body.links.find((link: { rel: string[] }) =>
      link.rel.includes("self"),
    );
    expect(self?.href).toBe("/api/health");
  });

  it("GET /me returns 401 without session", async () => {
    const app = createHttpApp({
      editorOrigin: "http://localhost:5173",
      publicApiPrefix: "/api",
    });
    const response = await app.request("http://localhost/me");
    expect(response.status).toBe(401);
  });

  it("GET /stories returns 401 without session", async () => {
    const app = createHttpApp({
      editorOrigin: "http://localhost:5173",
      publicApiPrefix: "/api",
    });
    const response = await app.request("http://localhost/stories");
    expect(response.status).toBe(401);
  });

  it("does not expose POST /oauth/token on the public HTTP surface", async () => {
    const app = createHttpApp({
      editorOrigin: "http://localhost:5173",
      publicApiPrefix: "/api",
    });
    const response = await app.request("http://localhost/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "grant_type=password&username=u&password=p",
    });
    expect(response.status).toBe(404);
  });
});
