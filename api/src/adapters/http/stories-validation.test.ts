import { describe, expect, it } from "vitest";

import { structuralEntityId } from "../../domain/story/minimal-story-graph-factory.js";
import { createStoryStack } from "../story/create-story-stack.js";
import { createHttpApp } from "./app.js";

async function registerAndGetCookie(
  app: ReturnType<typeof createHttpApp>,
  emailSuffix: string,
) {
  const registerResponse = await app.request("http://localhost/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: `validation-${emailSuffix}@example.com`,
      password: "password12",
      confirmPassword: "password12",
    }),
  });
  expect(registerResponse.status).toBe(201);
  return registerResponse.headers.get("set-cookie")?.split(";")[0] ?? "";
}

const PLAY_READY_SET_ID = "play_ready_stage";

function withSetPlayReady<T extends Record<string, unknown>>(document: T): T {
  const set = {
    id: PLAY_READY_SET_ID,
    name: "Play ready stage",
    identity: { idOverride: false },
  };
  const libraries = (document.libraries as Record<string, unknown>) ?? {};
  const scenes = Array.isArray(document.scenes) ? document.scenes : [];
  return {
    ...document,
    libraries: { ...libraries, sets: [set] },
    scenes: scenes.map((scene) => ({
      ...(scene as Record<string, unknown>),
      attachedSetIds: [PLAY_READY_SET_ID],
      activeSetId: PLAY_READY_SET_ID,
    })),
  };
}

function withoutSetAssignments<T extends Record<string, unknown>>(document: T): T {
  const libraries = (document.libraries as Record<string, unknown>) ?? {};
  const scenes = Array.isArray(document.scenes) ? document.scenes : [];
  return {
    ...document,
    libraries: { ...libraries, sets: [] },
    scenes: scenes.map((scene) => ({
      ...(scene as Record<string, unknown>),
      attachedSetIds: [],
      activeSetId: null,
    })),
  };
}

describe("GET /stories/:storyId/validation", () => {
  it("returns warnings after PUT when timer has no completion reaction", async () => {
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
    const document = created.properties.document as {
      entry: { beatId: string; sceneId: string };
    };
    const beatId = document.entry.beatId;
    const sceneId = document.entry.sceneId;
    const attachmentId = "att_test_timer";

    const putResponse = await app.request(`http://localhost/stories/${storyId}`, {
      method: "PUT",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Timer story",
        document: {
          ...created.properties.document,
          beats: [
            {
              id: beatId,
              sceneId,
              kind: "narration",
              title: "Entry beat",
              body: {
                text: "Wait.",
                attachments: [
                  {
                    id: attachmentId,
                    kind: "timer",
                    durationMs: 2000,
                  },
                ],
              },
              reactions: [
                {
                  on: "beat.entered",
                  do: [{ op: "startTimer", attachmentId }],
                },
              ],
            },
          ],
        },
      }),
    });
    expect(putResponse.status).toBe(200);

    const validationResponse = await app.request(
      `http://localhost/stories/${storyId}/validation`,
      { headers: { cookie } },
    );
    expect(validationResponse.status).toBe(200);
    const body = await validationResponse.json();
    expect(body.class).toEqual(expect.arrayContaining(["story-validation"]));
    expect(body.properties.storyId).toBe(storyId);
    expect(body.properties.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "ORPHAN_TIMER_COMPLETION" }),
      ]),
    );
  });

  it("returns ORPHAN_NARRATION_PATH warning for unreferenced narration paths", async () => {
    const app = createHttpApp({
      editorOrigin: "http://localhost:5173",
      publicApiPrefix: "/api",
    });
    const cookie = await registerAndGetCookie(app, "orphan-narration");

    const createResponse = await app.request("http://localhost/stories", {
      method: "POST",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const created = await createResponse.json();
    const storyId = created.properties.id as string;
    const document = created.properties.document as {
      entry: { beatId: string; sceneId: string };
      beats: unknown[];
      edges: { beat: unknown[] };
    };
    const beatId = document.entry.beatId;
    const sceneId = document.entry.sceneId;
    const targetId = structuralEntityId(storyId, "beat_2");
    const referencedPathId = "path_referenced_warn";
    const orphanPathId = "path_orphan_warn";

    const putResponse = await app.request(`http://localhost/stories/${storyId}`, {
      method: "PUT",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Orphan narration path",
        document: withSetPlayReady({
          ...document,
          beats: [
            {
              id: beatId,
              sceneId,
              kind: "narration",
              title: "Entry beat",
              body: { text: "Start." },
              reactions: [
                {
                  on: "beat.entered",
                  do: [{ op: "followEdge", edgeId: referencedPathId }],
                },
              ],
            },
            {
              id: targetId,
              sceneId,
              kind: "narration",
              title: "Next",
              body: { text: "next" },
            },
          ],
          edges: {
            ...document.edges,
            beat: [
              {
                id: referencedPathId,
                fromBeatId: beatId,
                toBeatId: targetId,
                kind: "default",
              },
              {
                id: orphanPathId,
                fromBeatId: beatId,
                toBeatId: targetId,
              },
            ],
          },
        }),
      }),
    });
    expect(putResponse.status).toBe(200);

    const validationResponse = await app.request(
      `http://localhost/stories/${storyId}/validation`,
      { headers: { cookie } },
    );
    expect(validationResponse.status).toBe(200);
    const body = await validationResponse.json();
    expect(body.properties.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "ORPHAN_NARRATION_PATH",
          edgeId: orphanPathId,
          beatId,
        }),
      ]),
    );
    // Legacy followEdge fixtures are routed to needs_author; orphan paths stay warnings.
    expect(
      (body.properties.errors ?? []).some(
        (issue: { code: string }) => issue.code === "ORPHAN_NARRATION_PATH",
      ),
    ).toBe(false);
  });

  it("returns structural errors for choice options missing Goes to targets", async () => {
    const app = createHttpApp({
      editorOrigin: "http://localhost:5173",
      publicApiPrefix: "/api",
    });
    const cookie = await registerAndGetCookie(app, "choice-errors");

    const createResponse = await app.request("http://localhost/stories", {
      method: "POST",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const created = await createResponse.json();
    const storyId = created.properties.id as string;
    const document = created.properties.document as {
      entry: { beatId: string; sceneId: string };
      beats: unknown[];
      edges: { beat: unknown[] };
    };
    const sceneId = document.entry.sceneId;
    const choiceId = "choice_branch";

    const putResponse = await app.request(`http://localhost/stories/${storyId}`, {
      method: "PUT",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Branch story",
        document: {
          ...created.properties.document,
          beats: [
            ...document.beats,
            {
              id: choiceId,
              sceneId,
              kind: "choice",
              title: "Fork",
              body: {},
            },
          ],
          edges: {
            ...document.edges,
            beat: [
              {
                id: "path_missing",
                fromBeatId: choiceId,
                kind: "choice",
                label: "A",
              },
            ],
          },
        },
      }),
    });
    expect(putResponse.status).toBe(200);

    const validationResponse = await app.request(
      `http://localhost/stories/${storyId}/validation`,
      { headers: { cookie } },
    );
    expect(validationResponse.status).toBe(200);
    const body = await validationResponse.json();
    expect(body.properties.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "MISSING_PATH_TARGET" }),
      ]),
    );
  });

  it("returns validation for stories saved through injected runtime stack handlers", async () => {
    const stack = createStoryStack();
    const app = createHttpApp({
      editorOrigin: "http://localhost:5173",
      publicApiPrefix: "/api",
      listOwnedStories: stack.listOwnedStories,
      createStory: stack.createStory,
      getStory: stack.getStory,
      updateStory: stack.updateStory,
      getStoryValidation: stack.getStoryValidation,
    });
    const cookie = await registerAndGetCookie(app, "runtime-stack");

    const createResponse = await app.request("http://localhost/stories", {
      method: "POST",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const created = await createResponse.json();
    const storyId = created.properties.id as string;

    const validationResponse = await app.request(
      `http://localhost/stories/${storyId}/validation`,
      { headers: { cookie } },
    );
    expect(validationResponse.status).toBe(200);
  });
});

function actionNames(body: { actions?: Array<{ name: string }> }): string[] {
  return (body.actions ?? []).map((action) => action.name);
}

describe("story play affordance on GET/PUT", () => {
  it("omits play when persisted validation has errors", async () => {
    const app = createHttpApp({
      editorOrigin: "http://localhost:5173",
      publicApiPrefix: "/api",
    });
    const cookie = await registerAndGetCookie(app, "play-errors");

    const createResponse = await app.request("http://localhost/stories", {
      method: "POST",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const created = await createResponse.json();
    const storyId = created.properties.id as string;
    const document = created.properties.document as {
      entry: { sceneId: string };
      beats: unknown[];
      edges: { beat: unknown[] };
    };
    const sceneId = document.entry.sceneId;
    const choiceId = "choice_missing_target";

    await app.request(`http://localhost/stories/${storyId}`, {
      method: "PUT",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Broken branch",
        document: {
          ...created.properties.document,
          beats: [
            ...document.beats,
            {
              id: choiceId,
              sceneId,
              kind: "choice",
              title: "Fork",
              body: {},
            },
          ],
          edges: {
            ...document.edges,
            beat: [
              {
                id: "path_missing",
                fromBeatId: choiceId,
                kind: "choice",
                label: "A",
              },
            ],
          },
        },
      }),
    });

    const getResponse = await app.request(`http://localhost/stories/${storyId}`, {
      headers: { cookie },
    });
    const body = await getResponse.json();
    expect(actionNames(body)).not.toContain("play");
  });

  it("omits play when validation has attribute reference errors", async () => {
    const app = createHttpApp({
      editorOrigin: "http://localhost:5173",
      publicApiPrefix: "/api",
    });
    const cookie = await registerAndGetCookie(app, "attr-ref-errors");

    const createResponse = await app.request("http://localhost/stories", {
      method: "POST",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const created = await createResponse.json();
    const storyId = created.properties.id as string;
    const document = created.properties.document as {
      entry: { beatId: string; sceneId: string };
      edges: { beat: unknown[] };
    };
    const beatId = document.entry.beatId;

    await app.request(`http://localhost/stories/${storyId}`, {
      method: "PUT",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Bad attribute ref",
        document: {
          ...created.properties.document,
          edges: {
            ...document.edges,
            beat: [
              {
                id: "path_flat_key",
                fromBeatId: beatId,
                effects: [{ op: "setAttribute", key: "visit_count", value: 1 }],
              },
            ],
          },
        },
      }),
    });

    const getResponse = await app.request(`http://localhost/stories/${storyId}`, {
      headers: { cookie },
    });
    const body = await getResponse.json();
    expect(actionNames(body)).not.toContain("play");
    const validationResponse = await app.request(
      `http://localhost/stories/${storyId}/validation`,
      { headers: { cookie } },
    );
    const validationBody = await validationResponse.json();
    expect(validationBody.properties.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "UNKNOWN_ATTRIBUTE_REFERENCE" }),
      ]),
    );
  });

  it("includes play when only validation warnings are present", async () => {
    const app = createHttpApp({
      editorOrigin: "http://localhost:5173",
      publicApiPrefix: "/api",
    });
    const cookie = await registerAndGetCookie(app, "play-warnings");

    const createResponse = await app.request("http://localhost/stories", {
      method: "POST",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const created = await createResponse.json();
    const storyId = created.properties.id as string;
    const document = created.properties.document as {
      entry: { beatId: string; sceneId: string };
    };
    const beatId = document.entry.beatId;
    const sceneId = document.entry.sceneId;

    const putResponse = await app.request(`http://localhost/stories/${storyId}`, {
      method: "PUT",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Warn timer",
        document: withSetPlayReady({
          ...created.properties.document,
          beats: [
            {
              id: beatId,
              sceneId,
              kind: "narration",
              title: "Entry beat",
              body: {
                // Empty entry narration is a warning (EMPTY_ENTRY_BEAT_NARRATION), not an error.
                text: "",
              },
            },
          ],
        }),
      }),
    });
    expect(putResponse.status).toBe(200);
    const putBody = await putResponse.json();
    expect(actionNames(putBody)).toContain("play");

    const getResponse = await app.request(`http://localhost/stories/${storyId}`, {
      headers: { cookie },
    });
    const getBody = await getResponse.json();
    const play = (getBody.actions ?? []).find(
      (action: { name: string }) => action.name === "play",
    );
    expect(play?.href).toBe(`/api/stories/${storyId}`);
  });

  it("returns sceneId on set assignment validation errors", async () => {
    const app = createHttpApp({
      editorOrigin: "http://localhost:5173",
      publicApiPrefix: "/api",
    });
    const cookie = await registerAndGetCookie(app, "set-scene-id-wire");

    const createResponse = await app.request("http://localhost/stories", {
      method: "POST",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const created = await createResponse.json();
    const storyId = created.properties.id as string;
    const document = created.properties.document as {
      entry: { sceneId: string };
      scenes: Array<{ id: string }>;
    };
    const sceneId = document.entry.sceneId;

    const putResponse = await app.request(`http://localhost/stories/${storyId}`, {
      method: "PUT",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "No sets",
        document: withoutSetAssignments(created.properties.document),
      }),
    });
    expect(putResponse.status).toBe(200);

    const validationResponse = await app.request(
      `http://localhost/stories/${storyId}/validation`,
      { headers: { cookie } },
    );
    expect(validationResponse.status).toBe(200);
    const validationBody = await validationResponse.json();
    expect(validationBody.properties.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "SCENE_NO_ATTACHED_SETS",
          sceneId,
        }),
      ]),
    );
    expect(document.scenes.length).toBeGreaterThanOrEqual(1);
  });
});