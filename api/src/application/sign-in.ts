import type { AccountRepository } from "../domain/ports/account-repository.js";
import type { BffSessionRepository } from "../domain/ports/bff-session-repository.js";
import type { Clock } from "../domain/ports/clock.js";
import type { CredentialRepository } from "../domain/ports/credential-repository.js";
import type { OAuthTokenService } from "../domain/ports/oauth-token-service.js";
import type { PasswordHasher } from "../domain/ports/password-hasher.js";
import type { Principal } from "../domain/principal.js";
import { InvalidCredentialsError } from "./sign-in-errors.js";

export type SignInInput = {
  email: string;
  password: string;
};

export type SignInResult = {
  sessionId: string;
  expiresAt: Date;
  principal: Principal;
};

export type SignInDeps = {
  accountRepository: AccountRepository;
  credentialRepository: CredentialRepository;
  passwordHasher: PasswordHasher;
  oauthTokenService: OAuthTokenService;
  bffSessionRepository: BffSessionRepository;
  clock: Clock;
  oauthClientId: string;
  sessionTtlSeconds: number;
};

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function signIn(
  deps: SignInDeps,
  input: SignInInput,
): Promise<SignInResult> {
  const email = normalizeEmail(input.email);
  const account = await deps.accountRepository.findByEmail(email);
  if (!account) {
    throw new InvalidCredentialsError();
  }

  const passwordHash = await deps.credentialRepository.getPasswordHash(account.id);
  if (!passwordHash) {
    throw new InvalidCredentialsError();
  }

  const valid = await deps.passwordHasher.verify(input.password, passwordHash);
  if (!valid) {
    throw new InvalidCredentialsError();
  }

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