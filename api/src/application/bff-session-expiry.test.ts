import { describe, expect, it } from "vitest";

import { InMemoryAccountRepository } from "../adapters/auth/in-memory/account-repository.js";
import { InMemoryAccountRegistrationPersistence } from "../adapters/auth/in-memory/account-registration-persistence.js";
import { InMemoryBffSessionRepository } from "../adapters/auth/in-memory/bff-session-repository.js";
import { InMemoryCredentialRepository } from "../adapters/auth/in-memory/credential-repository.js";
import { InMemoryOAuthTokenService } from "../adapters/auth/in-memory/oauth-token-service.js";
import { FakePasswordHasher } from "../adapters/auth/fake-password-hasher.js";
import type { Clock } from "../domain/ports/clock.js";
import { registerAccount, type RegisterAccountDeps } from "./register-account.js";
import { resolveBffPrincipal } from "./resolve-bff-principal.js";
import { signIn, type SignInDeps } from "./sign-in.js";

const SESSION_TTL_SECONDS = 604_800;

class MutableClock implements Clock {
  constructor(private current: Date) {}

  now(): Date {
    return this.current;
  }

  advanceMs(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
}

function createDeps() {
  const accountRepository = new InMemoryAccountRepository();
  const credentialRepository = new InMemoryCredentialRepository();
  const bffSessionRepository = new InMemoryBffSessionRepository(accountRepository);
  const oauthTokenService = new InMemoryOAuthTokenService();
  const passwordHasher = new FakePasswordHasher();
  const clock = new MutableClock(new Date("2026-01-01T12:00:00.000Z"));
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

  return { registerDeps, signInDeps, bffSessionRepository, oauthTokenService, clock };
}

describe("BFF session expiry", () => {
  it("returns null principal when clock is past expires_at", async () => {
    const { registerDeps, bffSessionRepository, clock } = createDeps();

    const registered = await registerAccount(registerDeps, {
      email: "author@example.com",
      password: "password12",
      confirmPassword: "password12",
      displayName: null,
    });

    clock.advanceMs(SESSION_TTL_SECONDS * 1000 + 1);

    const principal = await resolveBffPrincipal(
      { bffSessionRepository, clock },
      registered.sessionId,
    );
    expect(principal).toBeNull();
  });

  it("does not extend absolute TTL after activity", async () => {
    const { registerDeps, bffSessionRepository, clock } = createDeps();

    const registered = await registerAccount(registerDeps, {
      email: "author@example.com",
      password: "password12",
      confirmPassword: "password12",
      displayName: null,
    });

    const sessionAfterLogin = await bffSessionRepository.findById(registered.sessionId);
    expect(sessionAfterLogin).not.toBeNull();
    const originalExpiry = sessionAfterLogin!.expiresAt.getTime();

    clock.advanceMs(60 * 60 * 1000);

    const principalWhileValid = await resolveBffPrincipal(
      { bffSessionRepository, clock },
      registered.sessionId,
    );
    expect(principalWhileValid).not.toBeNull();

    const sessionAfterActivity = await bffSessionRepository.findById(
      registered.sessionId,
    );
    expect(sessionAfterActivity!.expiresAt.getTime()).toBe(originalExpiry);

    clock.advanceMs(SESSION_TTL_SECONDS * 1000);

    const principalAfterExpiry = await resolveBffPrincipal(
      { bffSessionRepository, clock },
      registered.sessionId,
    );
    expect(principalAfterExpiry).toBeNull();
  });

  it("still resolves principal when linked refresh token is revoked (TR-13)", async () => {
    const { registerDeps, signInDeps, bffSessionRepository, oauthTokenService, clock } =
      createDeps();

    await registerAccount(registerDeps, {
      email: "author@example.com",
      password: "password12",
      confirmPassword: "password12",
      displayName: null,
    });

    const signedIn = await signIn(signInDeps, {
      email: "author@example.com",
      password: "password12",
    });

    const session = await bffSessionRepository.findById(signedIn.sessionId);
    expect(session?.refreshTokenId).toBeTruthy();

    await oauthTokenService.revokeRefreshToken(session!.refreshTokenId!);
    expect(await oauthTokenService.isRefreshTokenRevoked(session!.refreshTokenId!)).toBe(
      true,
    );

    const principal = await resolveBffPrincipal(
      { bffSessionRepository, clock },
      signedIn.sessionId,
    );
    expect(principal).toEqual(signedIn.principal);
  });
});