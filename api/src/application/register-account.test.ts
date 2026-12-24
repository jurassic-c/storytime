import { describe, expect, it } from "vitest";

import { InMemoryAccountRepository } from "../adapters/auth/in-memory/account-repository.js";
import { InMemoryBffSessionRepository } from "../adapters/auth/in-memory/bff-session-repository.js";
import { InMemoryCredentialRepository } from "../adapters/auth/in-memory/credential-repository.js";
import { InMemoryOAuthTokenService } from "../adapters/auth/in-memory/oauth-token-service.js";
import { FakePasswordHasher } from "../adapters/auth/fake-password-hasher.js";
import { InMemoryAccountRegistrationPersistence } from "../adapters/auth/in-memory/account-registration-persistence.js";
import type { Clock } from "../domain/ports/clock.js";
import { EmailTakenError, RegisterValidationError } from "./register-errors.js";
import { registerAccount, type RegisterAccountDeps } from "./register-account.js";

class FixedClock implements Clock {
  constructor(private readonly fixed: Date) {}

  now(): Date {
    return this.fixed;
  }
}

const SESSION_TTL_SECONDS = 604_800;
const NOW = new Date("2026-01-01T12:00:00.000Z");

function createDeps(overrides: Partial<RegisterAccountDeps> = {}): RegisterAccountDeps {
  const accountRepository = new InMemoryAccountRepository();
  const credentialRepository = new InMemoryCredentialRepository();
  const bffSessionRepository = new InMemoryBffSessionRepository(accountRepository);
  const accountRegistrationPersistence = new InMemoryAccountRegistrationPersistence(
    accountRepository,
    credentialRepository,
  );

  return {
    accountRepository,
    accountRegistrationPersistence,
    credentialRepository,
    passwordHasher: new FakePasswordHasher(),
    oauthTokenService: new InMemoryOAuthTokenService(),
    bffSessionRepository,
    clock: new FixedClock(NOW),
    authIssuer: "http://localhost:8080/api",
    oauthClientId: "storytime-bff",
    sessionTtlSeconds: SESSION_TTL_SECONDS,
    ...overrides,
  };
}

const validInput = {
  email: "author@example.com",
  password: "password12",
  confirmPassword: "password12",
  displayName: "Alex",
};

describe("registerAccount", () => {
  it("registers successfully with session ~7 days from now", async () => {
    const deps = createDeps();
    const result = await registerAccount(deps, validInput);

    expect(result.principal.email).toBe("author@example.com");
    expect(result.principal.displayName).toBe("Alex");
    expect(result.sessionId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );

    const expectedExpiry = new Date(NOW.getTime() + SESSION_TTL_SECONDS * 1000);
    expect(result.expiresAt.getTime()).toBe(expectedExpiry.getTime());

    const session = await deps.bffSessionRepository.findById(result.sessionId);
    expect(session?.expiresAt.getTime()).toBe(expectedExpiry.getTime());
  });

  it("rejects duplicate email with 409-class error", async () => {
    const deps = createDeps();
    await registerAccount(deps, validInput);

    await expect(registerAccount(deps, validInput)).rejects.toBeInstanceOf(
      EmailTakenError,
    );
  });

  it("rejects confirm password mismatch", async () => {
    const deps = createDeps();
    await expect(
      registerAccount(deps, {
        ...validInput,
        confirmPassword: "different1",
      }),
    ).rejects.toMatchObject({
      name: "RegisterValidationError",
      fields: { confirmPassword: expect.any(String) },
    } satisfies Partial<RegisterValidationError>);
  });

  it("enforces password length 8–128", async () => {
    const deps = createDeps();

    await expect(
      registerAccount(deps, {
        ...validInput,
        password: "short",
        confirmPassword: "short",
      }),
    ).rejects.toMatchObject({
      fields: { password: expect.any(String) },
    });

    const longPassword = "a".repeat(129);
    await expect(
      registerAccount(deps, {
        ...validInput,
        password: longPassword,
        confirmPassword: longPassword,
      }),
    ).rejects.toMatchObject({
      fields: { password: expect.any(String) },
    });
  });

  it("enforces displayName max 64 characters", async () => {
    const deps = createDeps();
    await expect(
      registerAccount(deps, {
        ...validInput,
        displayName: "x".repeat(65),
      }),
    ).rejects.toMatchObject({
      fields: { displayName: expect.any(String) },
    });
  });

  it("stores a password hash that is not the plaintext password", async () => {
    const deps = createDeps();
    const result = await registerAccount(deps, validInput);

    const hash = await deps.credentialRepository.getPasswordHash(
      result.principal.accountId,
    );
    expect(hash).toBeTruthy();
    expect(hash).not.toBe(validInput.password);
  });

  it("issues a new session id on each successful register", async () => {
    const deps = createDeps();
    const first = await registerAccount(deps, validInput);
    const second = await registerAccount(deps, {
      ...validInput,
      email: "other@example.com",
    });

    expect(second.sessionId).not.toBe(first.sessionId);
  });
});