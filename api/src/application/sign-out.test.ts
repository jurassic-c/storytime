import { describe, expect, it } from "vitest";

import { InMemoryAccountRepository } from "../adapters/auth/in-memory/account-repository.js";
import { InMemoryAccountRegistrationPersistence } from "../adapters/auth/in-memory/account-registration-persistence.js";
import { InMemoryBffSessionRepository } from "../adapters/auth/in-memory/bff-session-repository.js";
import { InMemoryCredentialRepository } from "../adapters/auth/in-memory/credential-repository.js";
import { InMemoryOAuthTokenService } from "../adapters/auth/in-memory/oauth-token-service.js";
import { FakePasswordHasher } from "../adapters/auth/fake-password-hasher.js";
import type { Clock } from "../domain/ports/clock.js";
import { registerAccount, type RegisterAccountDeps } from "./register-account.js";
import { signIn, type SignInDeps } from "./sign-in.js";
import { signOut, type SignOutDeps } from "./sign-out.js";

class FixedClock implements Clock {
  constructor(private readonly fixed: Date) {}

  now(): Date {
    return this.fixed;
  }
}

const SESSION_TTL_SECONDS = 604_800;
const NOW = new Date("2026-01-01T12:00:00.000Z");

function createStack() {
  const accountRepository = new InMemoryAccountRepository();
  const credentialRepository = new InMemoryCredentialRepository();
  const bffSessionRepository = new InMemoryBffSessionRepository(accountRepository);
  const oauthTokenService = new InMemoryOAuthTokenService();
  const passwordHasher = new FakePasswordHasher();
  const clock = new FixedClock(NOW);
  const accountRegistrationPersistence = new InMemoryAccountRegistrationPersistence(
    accountRepository,
    credentialRepository,
  );

  const registerDeps: RegisterAccountDeps = {
    accountRepository,
    accountRegistrationPersistence,
    credentialRepository,
    passwordHasher,
    oauthTokenService,
    bffSessionRepository,
    clock,
    authIssuer: "http://localhost:8080/api",
    oauthClientId: "storytime-bff",
    sessionTtlSeconds: SESSION_TTL_SECONDS,
  };

  const signInDeps: SignInDeps = {
    accountRepository,
    credentialRepository,
    passwordHasher,
    oauthTokenService,
    bffSessionRepository,
    clock,
    oauthClientId: "storytime-bff",
    sessionTtlSeconds: SESSION_TTL_SECONDS,
  };

  const signOutDeps: SignOutDeps = {
    bffSessionRepository,
    oauthTokenService,
  };

  return { registerDeps, signInDeps, signOutDeps, bffSessionRepository, oauthTokenService };
}

describe("signOut", () => {
  it("deletes the BFF session and revokes the linked refresh token", async () => {
    const {
      registerDeps,
      signInDeps,
      signOutDeps,
      bffSessionRepository,
      oauthTokenService,
    } = createStack();

    await registerAccount(registerDeps, {
      email: "author@example.com",
      password: "password12",
      confirmPassword: "password12",
    });

    const signedIn = await signIn(signInDeps, {
      email: "author@example.com",
      password: "password12",
    });

    const sessionBefore = await bffSessionRepository.findById(signedIn.sessionId);
    expect(sessionBefore).not.toBeNull();
    const refreshId = sessionBefore!.refreshTokenId;
    expect(refreshId).toBeTruthy();

    await signOut(signOutDeps, { sessionId: signedIn.sessionId });

    expect(await bffSessionRepository.findById(signedIn.sessionId)).toBeNull();
    if (refreshId) {
      expect(await oauthTokenService.isRefreshTokenRevoked(refreshId)).toBe(true);
    }
  });

  it("is idempotent when session id is missing or unknown", async () => {
    const { signOutDeps } = createStack();

    await expect(signOut(signOutDeps, { sessionId: null })).resolves.toBeUndefined();
    await expect(
      signOut(signOutDeps, { sessionId: crypto.randomUUID() }),
    ).resolves.toBeUndefined();
  });
});