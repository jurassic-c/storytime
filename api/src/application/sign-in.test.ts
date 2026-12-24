import { describe, expect, it } from "vitest";

import { InMemoryAccountRepository } from "../adapters/auth/in-memory/account-repository.js";
import { InMemoryAccountRegistrationPersistence } from "../adapters/auth/in-memory/account-registration-persistence.js";
import { InMemoryBffSessionRepository } from "../adapters/auth/in-memory/bff-session-repository.js";
import { InMemoryCredentialRepository } from "../adapters/auth/in-memory/credential-repository.js";
import { InMemoryOAuthTokenService } from "../adapters/auth/in-memory/oauth-token-service.js";
import { FakePasswordHasher } from "../adapters/auth/fake-password-hasher.js";
import type { Clock } from "../domain/ports/clock.js";
import { registerAccount, type RegisterAccountDeps } from "./register-account.js";
import { InvalidCredentialsError } from "./sign-in-errors.js";
import { signIn, type SignInDeps } from "./sign-in.js";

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

  return {
    registerDeps,
    signInDeps,
    bffSessionRepository,
    oauthTokenService,
  };
}

describe("signIn", () => {
  it("signs in successfully with a new session ~7 days from now", async () => {
    const { registerDeps, signInDeps } = createStack();
    await registerAccount(registerDeps, {
      email: "author@example.com",
      password: "password12",
      confirmPassword: "password12",
      displayName: "Alex",
    });

    const result = await signIn(signInDeps, {
      email: "author@example.com",
      password: "password12",
    });

    expect(result.principal.email).toBe("author@example.com");
    expect(result.sessionId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
    const expectedExpiry = new Date(NOW.getTime() + SESSION_TTL_SECONDS * 1000);
    expect(result.expiresAt.getTime()).toBe(expectedExpiry.getTime());
  });

  it("rejects wrong password with the same error as unknown email", async () => {
    const { registerDeps, signInDeps } = createStack();
    await registerAccount(registerDeps, {
      email: "author@example.com",
      password: "password12",
      confirmPassword: "password12",
    });

    await expect(
      signIn(signInDeps, { email: "author@example.com", password: "wrongpass1" }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);

    await expect(
      signIn(signInDeps, { email: "missing@example.com", password: "password12" }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
  });

  it("issues a new session id on each successful login", async () => {
    const { registerDeps, signInDeps } = createStack();
    await registerAccount(registerDeps, {
      email: "author@example.com",
      password: "password12",
      confirmPassword: "password12",
    });

    const first = await signIn(signInDeps, {
      email: "author@example.com",
      password: "password12",
    });
    const second = await signIn(signInDeps, {
      email: "author@example.com",
      password: "password12",
    });

    expect(second.sessionId).not.toBe(first.sessionId);
  });

  it("resolves the same account id for repeated sign-in with the same email", async () => {
    const { registerDeps, signInDeps } = createStack();
    const registered = await registerAccount(registerDeps, {
      email: "author@example.com",
      password: "password12",
      confirmPassword: "password12",
    });

    const signedIn = await signIn(signInDeps, {
      email: "author@example.com",
      password: "password12",
    });

    expect(signedIn.principal.accountId).toBe(registered.principal.accountId);
  });
});