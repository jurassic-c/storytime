import { leanHypermediaDocumentSchema } from "@storytime/schema";
import type { Hono } from "hono";

import { updateStoryRequestSchema } from "@storytime/schema";

import type { CreateStory } from "../../application/create-story.js";
import {
  StoryForbiddenError,
  StoryNotFoundError,
  type GetStory,
} from "../../application/get-story.js";
import type { ListOwnedStories } from "../../application/list-owned-stories.js";
import type { GetStoryValidation } from "../../application/get-story-validation.js";
import { buildOwnedStoryResourceDocument } from "../../application/build-owned-story-resource-document.js";
import {
  buildStoryCollectionDocument,
  buildStoryValidationDocument,
} from "../../application/story-hypermedia.js";
import {
  InvalidStoryDocumentError,
  type UpdateStory,
} from "../../application/update-story.js";
import { isStoryPutBodyTooLarge } from "./story-request-limits.js";
import { requirePrincipal } from "./session-middleware.js";
import type { SessionVariables } from "./session-middleware.js";

export type StoriesRoutesDeps = {
  publicApiPrefix: string;
  listOwnedStories: ListOwnedStories;
  createStory: CreateStory;
  getStory: GetStory;
  updateStory: UpdateStory;
  getStoryValidation: GetStoryValidation;
};

export function registerStoriesRoutes(
  app: Hono<{ Variables: SessionVariables }>,
  deps: StoriesRoutesDeps,
): void {
  app.get("/stories", async (c) => {
    const denied = requirePrincipal(() => c.get("principal"));
    if (denied) return denied;
    const principal = c.get("principal");
    if (!principal) {
      return c.body(null, 401);
    }

    const stories = await deps.listOwnedStories({
      ownerAccountId: principal.accountId,
    });
    const document = leanHypermediaDocumentSchema.parse(
      buildStoryCollectionDocument(deps.publicApiPrefix, stories),
    );
    return c.json(document);
  });

  app.post("/stories", async (c) => {
    const denied = requirePrincipal(() => c.get("principal"));
    if (denied) return denied;
    const principal = c.get("principal");
    if (!principal) {
      return c.body(null, 401);
    }

    let body: { title?: string } = {};
    const contentType = c.req.header("content-type") ?? "";
    if (contentType.includes("application/json")) {
      try {
        body = (await c.req.json()) as { title?: string };
      } catch {
        body = {};
      }
    }

    const story = await deps.createStory({
      ownerAccountId: principal.accountId,
      title: body.title,
    });
    const document = leanHypermediaDocumentSchema.parse(
      buildOwnedStoryResourceDocument(deps.publicApiPrefix, story, {
        canUpdate: true,
      }),
    );
    return c.json(document, 201);
  });

  app.get("/stories/:storyId", async (c) => {
    const denied = requirePrincipal(() => c.get("principal"));
    if (denied) return denied;
    const principal = c.get("principal");
    if (!principal) {
      return c.body(null, 401);
    }

    const storyId = c.req.param("storyId");
    try {
      const story = await deps.getStory({
        storyId,
        ownerAccountId: principal.accountId,
      });
      const document = leanHypermediaDocumentSchema.parse(
        buildOwnedStoryResourceDocument(deps.publicApiPrefix, story, {
          canUpdate: true,
        }),
      );
      return c.json(document);
    } catch (error) {
      if (error instanceof StoryForbiddenError) {
        return c.body(null, 403);
      }
      if (error instanceof StoryNotFoundError) {
        return c.body(null, 404);
      }
      throw error;
    }
  });

  app.get("/stories/:storyId/validation", async (c) => {
    const denied = requirePrincipal(() => c.get("principal"));
    if (denied) return denied;
    const principal = c.get("principal");
    if (!principal) {
      return c.body(null, 401);
    }

    const storyId = c.req.param("storyId");
    try {
      const { validation } = await deps.getStoryValidation({
        storyId,
        ownerAccountId: principal.accountId,
      });
      const document = leanHypermediaDocumentSchema.parse(
        buildStoryValidationDocument(deps.publicApiPrefix, storyId, validation),
      );
      return c.json(document);
    } catch (error) {
      if (error instanceof StoryForbiddenError) {
        return c.body(null, 403);
      }
      if (error instanceof StoryNotFoundError) {
        return c.body(null, 404);
      }
      throw error;
    }
  });

  app.put("/stories/:storyId", async (c) => {
    const denied = requirePrincipal(() => c.get("principal"));
    if (denied) return denied;
    const principal = c.get("principal");
    if (!principal) {
      return c.body(null, 401);
    }

    if (isStoryPutBodyTooLarge(c.req.header("content-length"))) {
      return c.json(
        {
          class: ["error"],
          properties: {
            message: "Story document exceeds maximum size (5MB).",
          },
        },
        413,
      );
    }

    const storyId = c.req.param("storyId");
    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return c.json(
        {
          class: ["error"],
          properties: { message: "Invalid JSON body." },
        },
        400,
      );
    }

    const parsed = updateStoryRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json(
        {
          class: ["error"],
          properties: { message: "Invalid story document." },
        },
        400,
      );
    }

    try {
      const story = await deps.updateStory({
        storyId,
        ownerAccountId: principal.accountId,
        title: parsed.data.title,
        document: parsed.data.document,
      });
      const document = leanHypermediaDocumentSchema.parse(
        buildOwnedStoryResourceDocument(deps.publicApiPrefix, story, {
          canUpdate: true,
        }),
      );
      return c.json(document);
    } catch (error) {
      if (error instanceof StoryForbiddenError) {
        return c.body(null, 403);
      }
      if (error instanceof StoryNotFoundError) {
        return c.body(null, 404);
      }
      if (error instanceof InvalidStoryDocumentError) {
        return c.json(
          {
            class: ["error"],
            properties: { message: error.message },
          },
          400,
        );
      }
      throw error;
    }
  });
}