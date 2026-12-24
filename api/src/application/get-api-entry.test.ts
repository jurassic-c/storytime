import { describe, expect, it } from "vitest";

import { getApiEntryDocument, getHealthDocument } from "./get-api-entry.js";

describe("getApiEntryDocument", () => {
  it("unsigned entry exposes login and register actions with /api-prefixed hrefs", () => {
    const document = getApiEntryDocument({
      principal: null,
      publicApiPrefix: "/api",
    });

    expect(document.properties).toMatchObject({
      name: "storytime-api",
      authenticated: false,
    });

    const login = document.actions.find((action) => action.name === "login");
    const register = document.actions.find((action) => action.name === "register");

    expect(login).toBeDefined();
    expect(register).toBeDefined();
    expect(login!.href.startsWith("/api/")).toBe(true);
    expect(register!.href.startsWith("/api/")).toBe(true);
    expect(login!.href).toBe("/api/auth/login");
    expect(register!.href).toBe("/api/auth/register");

    const self = document.links.find((link) => link.rel.includes("self"));
    expect(self?.href).toBe("/api/");
  });

  it("includes sessionExpired on unsigned entry when the BFF cookie is stale", () => {
    const document = getApiEntryDocument({
      principal: null,
      publicApiPrefix: "/api",
      sessionExpired: true,
    });

    expect(document.properties.authenticated).toBe(false);
    expect(document.properties.sessionExpired).toBe(true);
    expect(document.actions.map((action) => action.name)).toEqual(["login", "register"]);
  });

  it("omits sessionExpired for visitors without a stale session cookie", () => {
    const document = getApiEntryDocument({
      principal: null,
      publicApiPrefix: "/api",
    });

    expect(document.properties.sessionExpired).toBeUndefined();
  });
});

describe("getHealthDocument", () => {
  it("health links use public API prefix", () => {
    const document = getHealthDocument({ publicApiPrefix: "/api" });
    const self = document.links.find((link) => link.rel.includes("self"));
    expect(self?.href).toBe("/api/health");
  });
});