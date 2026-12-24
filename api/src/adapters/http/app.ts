import { leanHypermediaDocumentSchema } from "@storytime/schema";
import { Hono } from "hono";
import { cors } from "hono/cors";

import {
  getApiEntryDocument,
  getHealthDocument,
} from "../../application/get-api-entry.js";
import { getCurrentUserDocument } from "../../application/get-current-user.js";
import type { CreateStory } from "../../application/create-story.js";
import type { GetStory } from "../../application/get-story.js";
import type { ListOwnedStories } from "../../application/list-owned-stories.js";
import type { GetStoryValidation } from "../../application/get-story-validation.js";
import type { UpdateStory } from "../../application/update-story.js";
import { createStoryStack } from "../story/create-story-stack.js";
import { registerStoriesRoutes } from "./stories-routes.js";
import {
  EmailTakenError,
  RegisterValidationError,
} from "../../application/register-errors.js";
import {
  createInMemoryAuthStack,
  createRegisterAccountHandler,
  createSignInHandler,
  createSignOutHandler,
  type RegisterAccountFn,
  type SignInFn,
  type SignOutFn,
} from "../auth/create-auth-stack.js";
import { InvalidCredentialsError } from "../../application/sign-in-errors.js";
import type { BffSessionRepository } from "../../domain/ports/bff-session-repository.js";
import type { Clock } from "../../domain/ports/clock.js";
import { SystemClock } from "../auth/system-clock.js";
import {
  createSessionMiddleware,
  requirePrincipal,
  type SessionVariables,
} from "./session-middleware.js";
import {
  clearSessionCookie,
  parseSessionCookie,
  setSessionCookie,
} from "./session-cookie.js";

export type HttpAppConfig = {
  editorOrigin: string;
  publicApiPrefix?: string;
  bffSessionRepository?: BffSessionRepository;
  sessionCookieName?: string;
  sessionTtlSeconds?: number;
  sessionCookieMaxAgeSeconds?: number;
  cookieSecure?: boolean;
  registerAccount?: RegisterAccountFn;
  signIn?: SignInFn;
  signOut?: SignOutFn;
  clock?: Clock;
  listOwnedStories?: ListOwnedStories;
  createStory?: CreateStory;
  getStory?: GetStory;
  updateStory?: UpdateStory;
  getStoryValidation?: GetStoryValidation;
};

export function createHttpApp(config: HttpAppConfig) {
  const publicApiPrefix = config.publicApiPrefix ?? "/api";
  const sessionTtlSeconds = config.sessionTtlSeconds ?? 604_800;
  const sessionCookieMaxAgeSeconds =
    config.sessionCookieMaxAgeSeconds ?? sessionTtlSeconds;
  const sessionCookieName = config.sessionCookieName ?? "storytime_session";
  const clock = config.clock ?? new SystemClock();

  const authStack = createInMemoryAuthStack({
    authIssuer: "http://localhost:8080/api",
    oauthClientId: "storytime-bff",
    sessionTtlSeconds,
    bffSessionRepository: config.bffSessionRepository,
    clock,
  });

  const bffSessionRepository = authStack.bffSessionRepository;
  const registerAccount =
    config.registerAccount ??
    createRegisterAccountHandler(authStack.registerAccountDeps);
  const signIn =
    config.signIn ?? createSignInHandler(authStack.signInDeps);
  const signOutHandler =
    config.signOut ?? createSignOutHandler(authStack.signOutDeps);

  const storyStack = createStoryStack({
    clock,
  });
  const listOwnedStories =
    config.listOwnedStories ?? storyStack.listOwnedStories;
  const createStory = config.createStory ?? storyStack.createStory;
  const getStory = config.getStory ?? storyStack.getStory;
  const updateStory = config.updateStory ?? storyStack.updateStory;
  const getStoryValidation =
    config.getStoryValidation ?? storyStack.getStoryValidation;

  const app = new Hono<{ Variables: SessionVariables }>();

  app.use(
    "*",
    cors({
      origin: config.editorOrigin,
      credentials: true,
    }),
  );

  app.use(
    "*",
    createSessionMiddleware({
      bffSessionRepository,
      sessionCookieName,
      clock,
    }),
  );

  app.get("/", (c) => {
    const document = leanHypermediaDocumentSchema.parse(
      getApiEntryDocument({
        principal: c.get("principal"),
        publicApiPrefix,
        sessionExpired: c.get("sessionExpired"),
      }),
    );
    return c.json(document);
  });

  app.get("/health", (c) => {
    const document = leanHypermediaDocumentSchema.parse(
      getHealthDocument({ publicApiPrefix }),
    );
    return c.json(document);
  });

  app.post("/auth/login", async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "invalid json" }, 400);
    }

    const payload = body as Record<string, unknown>;
    try {
      const result = await signIn({
        email: String(payload.email ?? ""),
        password: String(payload.password ?? ""),
      });

      setSessionCookie(c, {
        cookieName: sessionCookieName,
        sessionId: result.sessionId,
        maxAgeSeconds: sessionCookieMaxAgeSeconds,
        secure: config.cookieSecure ?? false,
      });

      const document = leanHypermediaDocumentSchema.parse(
        getApiEntryDocument({
          principal: result.principal,
          publicApiPrefix,
        }),
      );
      return c.json(document, 200);
    } catch (error) {
      if (error instanceof InvalidCredentialsError) {
        return c.json(
          {
            class: ["error"],
            properties: {
              message: "Invalid email or password",
            },
            links: [],
            actions: [],
          },
          401,
        );
      }
      throw error;
    }
  });

  app.post("/auth/register", async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "invalid json" }, 400);
    }

    const payload = body as Record<string, unknown>;
    try {
      const result = await registerAccount({
        email: String(payload.email ?? ""),
        password: String(payload.password ?? ""),
        confirmPassword: String(payload.confirmPassword ?? ""),
        displayName:
          payload.displayName === undefined || payload.displayName === null
            ? null
            : String(payload.displayName),
      });

      setSessionCookie(c, {
        cookieName: sessionCookieName,
        sessionId: result.sessionId,
        maxAgeSeconds: sessionCookieMaxAgeSeconds,
        secure: config.cookieSecure ?? false,
      });

      const document = leanHypermediaDocumentSchema.parse(
        getApiEntryDocument({
          principal: result.principal,
          publicApiPrefix,
        }),
      );
      return c.json(document, 201);
    } catch (error) {
      if (error instanceof RegisterValidationError) {
        return c.json(
          {
            class: ["error"],
            properties: {
              message: "validation failed",
              fields: error.fields,
            },
            links: [],
            actions: [],
          },
          400,
        );
      }
      if (error instanceof EmailTakenError) {
        return c.json(
          {
            class: ["error"],
            properties: {
              message: "email already registered",
              fields: { email: "An account with this email already exists" },
            },
            links: [],
            actions: [],
          },
          409,
        );
      }
      throw error;
    }
  });

  app.get("/me", (c) => {
    const denied = requirePrincipal(() => c.get("principal"));
    if (denied) return denied;
    const principal = c.get("principal");
    if (!principal) {
      return c.body(null, 401);
    }
    const document = leanHypermediaDocumentSchema.parse(
      getCurrentUserDocument(principal, publicApiPrefix),
    );
    return c.json(document);
  });

  registerStoriesRoutes(app, {
    publicApiPrefix,
    listOwnedStories,
    createStory,
    getStory,
    updateStory,
    getStoryValidation,
  });

  app.post("/auth/sign-out", async (c) => {
    const cookieHeader = c.req.header("cookie") ?? "";
    const sessionId =
      parseSessionCookie(cookieHeader, sessionCookieName) ?? null;

    await signOutHandler({ sessionId });

    clearSessionCookie(c, {
      cookieName: sessionCookieName,
      secure: config.cookieSecure ?? false,
    });

    const document = leanHypermediaDocumentSchema.parse(
      getApiEntryDocument({
        principal: null,
        publicApiPrefix,
      }),
    );
    return c.json(document, 200);
  });

  return app;
}