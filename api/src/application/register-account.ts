import { EmailTakenError, RegisterValidationError } from "./register-errors.js";
import type { AccountRepository } from "../domain/ports/account-repository.js";
import type { AccountRegistrationPersistence } from "../domain/ports/account-registration-persistence.js";
import type { BffSessionRepository } from "../domain/ports/bff-session-repository.js";
import type { Clock } from "../domain/ports/clock.js";
import type { CredentialRepository } from "../domain/ports/credential-repository.js";
import type { OAuthTokenService } from "../domain/ports/oauth-token-service.js";
import type { PasswordHasher } from "../domain/ports/password-hasher.js";
import type { Principal } from "../domain/principal.js";

export type RegisterAccountInput = {
  email: string;
  password: string;
  confirmPassword: string;
  displayName?: string | null;
};

export type RegisterAccountResult = {
  sessionId: string;
  expiresAt: Date;
  principal: Principal;
};

export type RegisterAccountDeps = {
  accountRepository: AccountRepository;
  accountRegistrationPersistence: AccountRegistrationPersistence;
  credentialRepository: CredentialRepository;
  passwordHasher: PasswordHasher;
  oauthTokenService: OAuthTokenService;
  bffSessionRepository: BffSessionRepository;
  clock: Clock;
  authIssuer: string;
  oauthClientId: string;
  sessionTtlSeconds: number;
};

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function validateDisplayName(displayName: string | null | undefined): string | null {
  if (displayName === undefined || displayName === null || displayName.trim() === "") {
    return null;
  }
  const trimmed = displayName.trim();
  if (trimmed.length > 64) {
    throw new RegisterValidationError({
      displayName: "Display name must be at most 64 characters",
    });
  }
  if (/[\x00-\x1f\x7f]/.test(trimmed)) {
    throw new RegisterValidationError({
      displayName: "Display name contains invalid characters",
    });
  }
  return trimmed;
}

function validateRegisterInput(input: RegisterAccountInput): {
  email: string;
  password: string;
  displayName: string | null;
} {
  const fields: Record<string, string> = {};
  const email = normalizeEmail(input.email);
  if (!email || !email.includes("@")) {
    fields.email = "Email is required";
  }

  const password = input.password ?? "";
  if (password.length < 8) {
    fields.password = "Password must be at least 8 characters";
  } else if (password.length > 128) {
    fields.password = "Password must be at most 128 characters";
  }

  if (input.confirmPassword !== input.password) {
    fields.confirmPassword = "Passwords do not match";
  }

  let displayName: string | null = null;
  try {
    displayName = validateDisplayName(input.displayName);
  } catch (error) {
    if (error instanceof RegisterValidationError) {
      Object.assign(fields, error.fields);
    } else {
      throw error;
    }
  }

  if (Object.keys(fields).length > 0) {
    throw new RegisterValidationError(fields);
  }

  return { email, password, displayName };
}

export async function registerAccount(
  deps: RegisterAccountDeps,
  input: RegisterAccountInput,
): Promise<RegisterAccountResult> {
  const { email, password, displayName } = validateRegisterInput(input);

  if (await deps.accountRepository.existsByEmail(email)) {
    throw new EmailTakenError();
  }

  const passwordHash = await deps.passwordHasher.hash(password);
  const account = await deps.accountRegistrationPersistence.createAccountWithCredential(
    {
      issuer: deps.authIssuer,
      email,
      displayName,
      passwordHash,
    },
  );

  const tokens = await deps.oauthTokenService.issueTokens(
    account.id,
    deps.oauthClientId,
  );

  const now = deps.clock.now();
  const expiresAt = new Date(now.getTime() + deps.sessionTtlSeconds * 1000);
  const session = await deps.bffSessionRepository.create({
    accountId: account.id,
    expiresAt,
    refreshTokenId: tokens.refreshTokenId,
  });

  const principal: Principal = {
    accountId: account.id,
    email: account.email,
    displayName: account.displayName,
  };

  return {
    sessionId: session.id,
    expiresAt: session.expiresAt,
    principal,
  };
}