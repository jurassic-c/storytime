import { serve } from "@hono/node-server";

import {
  createInMemoryAuthStack,
  createRegisterAccountHandler,
  createSignInHandler,
  createSignOutHandler,
} from "./adapters/auth/create-auth-stack.js";
import { createHttpApp } from "./adapters/http/app.js";
import { createStoryStack } from "./adapters/story/create-story-stack.js";
import { DrizzleStoryRepository } from "./adapters/persistence/drizzle/story-repository.js";
import { DrizzleAccountRegistrationPersistence } from "./adapters/persistence/drizzle/account-registration-persistence.js";
import { DrizzleAccountRepository } from "./adapters/persistence/drizzle/account-repository.js";
import { DrizzleBffSessionRepository } from "./adapters/persistence/drizzle/bff-session-repository.js";
import { DrizzleCredentialRepository } from "./adapters/persistence/drizzle/credential-repository.js";
import { createDrizzleClient } from "./adapters/persistence/drizzle/client.js";
import { DrizzleOAuthTokenService } from "./adapters/persistence/drizzle/oauth-token-service.js";
import { runAuthSeedHooks } from "./adapters/persistence/drizzle/seed.js";
import { BcryptPasswordHasher } from "./adapters/auth/bcrypt-password-hasher.js";
import { SystemClock } from "./adapters/auth/system-clock.js";
import type { RegisterAccountDeps } from "./application/register-account.js";
import type { BffSessionRepository } from "./domain/ports/bff-session-repository.js";

const config = {
  port: Number(process.env.PORT ?? "3000"),
  editorOrigin: process.env.EDITOR_ORIGIN ?? "http://localhost:5173",
  publicApiPrefix: process.env.PUBLIC_API_PREFIX ?? "/api",
  authStore: process.env.AUTH_STORE ?? "drizzle",
  storyStore: process.env.STORY_STORE ?? "drizzle",
  databaseUrl: process.env.DATABASE_URL,
  authIssuer: process.env.AUTH_ISSUER ?? "http://localhost:8080/api",
  sessionTtlSeconds: Number(process.env.SESSION_TTL_SECONDS ?? "604800"),
  sessionCookieMaxAgeSeconds: Number(
    process.env.SESSION_COOKIE_MAX_AGE_SECONDS ??
      process.env.SESSION_TTL_SECONDS ??
      "604800",
  ),
  oauthClientId: process.env.OAUTH_BFF_CLIENT_ID ?? "storytime-bff",
  cookieSecure: process.env.COOKIE_SECURE === "true",
  sessionCookieName: process.env.SESSION_COOKIE_NAME ?? "storytime_session",
  minioEndpoint: process.env.MINIO_ENDPOINT,
  minioRootUser: process.env.MINIO_ROOT_USER,
  minioRootPassword: process.env.MINIO_ROOT_PASSWORD,
};

async function createRuntimeAuth(): Promise<{
  bffSessionRepository: BffSessionRepository;
  registerAccount: ReturnType<typeof createRegisterAccountHandler>;
  signIn: ReturnType<typeof createSignInHandler>;
  signOut: ReturnType<typeof createSignOutHandler>;
}> {
  if (config.authStore === "memory" || !config.databaseUrl) {
    const stack = createInMemoryAuthStack({
      authIssuer: config.authIssuer,
      oauthClientId: config.oauthClientId,
      sessionTtlSeconds: config.sessionTtlSeconds,
    });
    return {
      bffSessionRepository: stack.bffSessionRepository,
      registerAccount: createRegisterAccountHandler(stack.registerAccountDeps),
      signIn: createSignInHandler(stack.signInDeps),
      signOut: createSignOutHandler(stack.signOutDeps),
    };
  }

  const db = createDrizzleClient(config.databaseUrl);
  const passwordHasher = new BcryptPasswordHasher(12);
  await runAuthSeedHooks(db, {
    authIssuer: config.authIssuer,
    passwordHasher,
  });
  const clock = new SystemClock();
  const accountRepository = new DrizzleAccountRepository(db);
  const accountRegistrationPersistence = new DrizzleAccountRegistrationPersistence(
    db,
  );
  const credentialRepository = new DrizzleCredentialRepository(db);
  const bffSessionRepository = new DrizzleBffSessionRepository(db);
  const oauthTokenService = new DrizzleOAuthTokenService(db, clock);

  const registerAccountDeps: RegisterAccountDeps = {
    accountRepository,
    accountRegistrationPersistence,
    credentialRepository,
    passwordHasher,
    oauthTokenService,
    bffSessionRepository,
    clock,
    authIssuer: config.authIssuer,
    oauthClientId: config.oauthClientId,
    sessionTtlSeconds: config.sessionTtlSeconds,
  };

  return {
    bffSessionRepository,
    registerAccount: createRegisterAccountHandler(registerAccountDeps),
    signIn: createSignInHandler({
      accountRepository,
      credentialRepository,
      passwordHasher,
      oauthTokenService,
      bffSessionRepository,
      clock,
      oauthClientId: config.oauthClientId,
      sessionTtlSeconds: config.sessionTtlSeconds,
    }),
    signOut: createSignOutHandler({
      bffSessionRepository,
      oauthTokenService,
    }),
  };
}

const { bffSessionRepository, registerAccount, signIn, signOut } =
  await createRuntimeAuth();

function createRuntimeStoryStack() {
  if (config.storyStore === "memory" || !config.databaseUrl) {
    return createStoryStack();
  }
  const db = createDrizzleClient(config.databaseUrl);
  return createStoryStack({
    storyRepository: new DrizzleStoryRepository(db),
  });
}

const storyStack = createRuntimeStoryStack();

const app = createHttpApp({
  editorOrigin: config.editorOrigin,
  publicApiPrefix: config.publicApiPrefix,
  bffSessionRepository,
  sessionCookieName: config.sessionCookieName,
  sessionTtlSeconds: config.sessionTtlSeconds,
  sessionCookieMaxAgeSeconds: config.sessionCookieMaxAgeSeconds,
  cookieSecure: config.cookieSecure,
  registerAccount,
  signIn,
  signOut,
  listOwnedStories: storyStack.listOwnedStories,
  createStory: storyStack.createStory,
  getStory: storyStack.getStory,
  updateStory: storyStack.updateStory,
  getStoryValidation: storyStack.getStoryValidation,
});

serve({ fetch: app.fetch, port: config.port, hostname: "0.0.0.0" }, (info) => {
  console.log(`Storytime API listening on http://localhost:${info.port}`);
});