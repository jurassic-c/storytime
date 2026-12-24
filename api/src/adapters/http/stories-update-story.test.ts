import { describe, expect, it } from "vitest";

import { MAX_STORY_PUT_BODY_BYTES } from "./story-request-limits.js";
import { createHttpApp } from "./app.js";

async function registerAndGetCookie(
  app: ReturnType<typeof createHttpApp>,
  emailSuffix: string,
) {
  const registerResponse = await app.request("http://localhost/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: `put-story-${emailSuffix}@example.com`,
      password: "password12",
      confirmPassword: "password12",
    }),
  });
  expect(registerResponse.status).toBe(201);
  return registerResponse.headers.get("set-cookie")?.split(";")[0] ?? "";
}

describe("PUT /stories/:storyId", () => {
  it("returns 401 without session", async () => {
    const app = createHttpApp({
      editorOrigin: "http://localhost:5173",
      publicApiPrefix: "/api",
    });
    const response = await app.request("http://localhost/stories/story-1", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ document: {} }),
    });
    expect(response.status).toBe(401);
  });

  it("round-trips title and document for the owner", async () => {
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
    const document = created.properties.document as Record<string, unknown>;

    const putResponse = await app.request(`http://localhost/stories/${storyId}`, {
      method: "PUT",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Moonlit Crossing",
        document: { ...document, title: "Moonlit Crossing" },
      }),
    });
    expect(putResponse.status).toBe(200);
    const body = await putResponse.json();
    expect(body.properties.title).toBe("Moonlit Crossing");
    expect(body.properties.version).toBe("1.0.0");

    const getResponse = await app.request(`http://localhost/stories/${storyId}`, {
      headers: { cookie },
    });
    const fetched = await getResponse.json();
    expect(fetched.properties.title).toBe("Moonlit Crossing");
  });

  it("returns 413 when Content-Length exceeds 5MB", async () => {
    const app = createHttpApp({
      editorOrigin: "http://localhost:5173",
      publicApiPrefix: "/api",
    });
    const cookie = await registerAndGetCookie(app, "big");

    const createResponse = await app.request("http://localhost/stories", {
      method: "POST",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const created = await createResponse.json();
    const storyId = created.properties.id as string;
    const document = created.properties.document as Record<string, unknown>;

    const putResponse = await app.request(`http://localhost/stories/${storyId}`, {
      method: "PUT",
      headers: {
        cookie,
        "Content-Type": "application/json",
        "Content-Length": String(MAX_STORY_PUT_BODY_BYTES + 1),
      },
      body: JSON.stringify({
        document,
      }),
    });
    expect(putResponse.status).toBe(413);
  });

  it("accepts legacy title-only scene payload via parseStoryDocument", async () => {
    const app = createHttpApp({
      editorOrigin: "http://localhost:5173",
      publicApiPrefix: "/api",
    });
    const cookie = await registerAndGetCookie(app, "legacy-title");

    const createResponse = await app.request("http://localhost/stories", {
      method: "POST",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const created = await createResponse.json();
    const storyId = created.properties.id as string;
    const document = created.properties.document as {
      entry: { beatId: string; sceneId: string };
      scenes: Array<Record<string, unknown>>;
      acts: unknown[];
      beats: unknown[];
      edges: unknown;
      formatVersion: number;
      id: string;
      title: string;
      version: string;
      libraries: unknown;
    };
    const sceneId = document.entry.sceneId;
    const beatId = document.entry.beatId;
    const legacyScene = {
      id: sceneId,
      title: "Harbor Watch",
      entryBeatId: beatId,
    };

    const putResponse = await app.request(`http://localhost/stories/${storyId}`, {
      method: "PUT",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        document: {
          ...document,
          scenes: [legacyScene],
        },
      }),
    });
    expect(putResponse.status).toBe(200);

    const getResponse = await app.request(`http://localhost/stories/${storyId}`, {
      headers: { cookie },
    });
    const fetched = await getResponse.json();
    const scene = (
      fetched.properties.document as { scenes: Array<{ name?: string; title?: string }> }
    ).scenes[0];
    expect(scene?.name).toBe("Harbor Watch");
    expect(scene).not.toHaveProperty("title");
  });

  it("returns 400 when document fails parseStoryDocument", async () => {
    const app = createHttpApp({
      editorOrigin: "http://localhost:5173",
      publicApiPrefix: "/api",
    });
    const cookie = await registerAndGetCookie(app, "bad-doc");

    const createResponse = await app.request("http://localhost/stories", {
      method: "POST",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const created = await createResponse.json();
    const storyId = created.properties.id as string;

    const putResponse = await app.request(`http://localhost/stories/${storyId}`, {
      method: "PUT",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        document: { formatVersion: 1, id: storyId },
      }),
    });
    expect(putResponse.status).toBe(400);
    const body = await putResponse.json();
    expect(body.properties.message).toMatch(/invalid story document/i);
  });

  it("rejects save when document id does not match story id", async () => {
    const app = createHttpApp({
      editorOrigin: "http://localhost:5173",
      publicApiPrefix: "/api",
    });
    const cookie = await registerAndGetCookie(app, "id-mismatch");

    const createResponse = await app.request("http://localhost/stories", {
      method: "POST",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const created = await createResponse.json();
    const storyId = created.properties.id as string;
    const document = created.properties.document as Record<string, unknown>;

    const putResponse = await app.request(`http://localhost/stories/${storyId}`, {
      method: "PUT",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        document: { ...document, id: "different-story-id" },
      }),
    });
    expect(putResponse.status).toBe(400);

    const getResponse = await app.request(`http://localhost/stories/${storyId}`, {
      method: "GET",
      headers: { cookie },
    });
    const current = await getResponse.json();
    expect(current.properties.document.id).toBe(storyId);
  });

  it("returns 403 when another account owns the story", async () => {
    const app = createHttpApp({
      editorOrigin: "http://localhost:5173",
      publicApiPrefix: "/api",
    });
    const ownerCookie = await registerAndGetCookie(app, "owner2");
    const otherCookie = await registerAndGetCookie(app, "other2");

    const createResponse = await app.request("http://localhost/stories", {
      method: "POST",
      headers: { cookie: ownerCookie, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const created = await createResponse.json();
    const storyId = created.properties.id as string;
    const document = created.properties.document as Record<string, unknown>;

    const putResponse = await app.request(`http://localhost/stories/${storyId}`, {
      method: "PUT",
      headers: { cookie: otherCookie, "Content-Type": "application/json" },
      body: JSON.stringify({ document }),
    });
    expect(putResponse.status).toBe(403);
  });
});