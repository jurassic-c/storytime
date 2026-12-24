import {
  registerAccount,
  type RegisterAccountDeps,
} from "../../application/register-account.js";
import { signIn, type SignInDeps } from "../../application/sign-in.js";
import { signOut, type SignOutDeps } from "../../application/sign-out.js";
import type { AccountRepository } from "../../domain/ports/account-repository.js";
import type { BffSessionRepository } from "../../domain/ports/bff-session-repository.js";
import type { Clock } from "../../domain/ports/clock.js";
import type { CredentialRepository } from "../../domain/ports/credential-repository.js";
import type { OAuthTokenService } from "../../domain/ports/oauth-token-service.js";
import type { PasswordHasher } from "../../domain/ports/password-hasher.js";
import { FakePasswordHasher } from "./fake-password-hasher.js";
import { InMemoryAccountRegistrationPersistence } from "./in-memory/account-registration-persistence.js";
import { InMemoryAccountRepository } from "./in-memory/account-repository.js";
import { InMemoryBffSessionRepository } from "./in-memory/bff-session-repository.js";
import { InMemoryCredentialRepository } from "./in-memory/credential-repository.js";
import { InMemoryOAuthTokenService } from "./in-memory/oauth-token-service.js";
import { SystemClock } from "./system-clock.js";

export type AuthStack = {
  registerAccountDeps: RegisterAccountDeps;
  signInDeps: SignInDeps;
  signOutDeps: SignOutDeps;
  accountRepository: AccountRepository;
  credentialRepository: CredentialRepository;
  bffSessionRepository: BffSessionRepository;
  oauthTokenService: OAuthTokenService;
  passwordHasher: PasswordHasher;
  clock: Clock;
};

export type AuthStackConfig = {
  authIssuer: string;
  oauthClientId: string;
  sessionTtlSeconds: number;
  accountRepository?: AccountRepository;
  credentialRepository?: CredentialRepository;
  bffSessionRepository?: BffSessionRepository;
  oauthTokenService?: OAuthTokenService;
  passwordHasher?: PasswordHasher;
  clock?: Clock;
};

export function createInMemoryAuthStack(config: AuthStackConfig): AuthStack {
  const accountRepository =
    config.accountRepository ?? new InMemoryAccountRepository();
  const credentialRepository =
    config.credentialRepository ?? new InMemoryCredentialRepository();
  const bffSessionRepository =
    config.bffSessionRepository ??
    new InMemoryBffSessionRepository(accountRepository);
  const passwordHasher = config.passwordHasher ?? new FakePasswordHasher();
  const clock = config.clock ?? new SystemClock();
  const oauthTokenService =
    config.oauthTokenService ?? new InMemoryOAuthTokenService();
  const accountRegistrationPersistence = new InMemoryAccountRegistrationPersistence(
    accountRepository,
    credentialRepository,
  );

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

  const signInDeps: SignInDeps = {
    accountRepository,
    credentialRepository,
    passwordHasher,
    oauthTokenService,
    bffSessionRepository,
    clock,
    oauthClientId: config.oauthClientId,
    sessionTtlSeconds: config.sessionTtlSeconds,
  };

  const signOutDeps: SignOutDeps = {
    bffSessionRepository,
    oauthTokenService,
  };

  return {
    registerAccountDeps,
    signInDeps,
    signOutDeps,
    accountRepository,
    credentialRepository,
    bffSessionRepository,
    oauthTokenService,
    passwordHasher,
    clock,
  };
}

export type RegisterAccountFn = (
  input: Parameters<typeof registerAccount>[1],
) => ReturnType<typeof registerAccount>;

export function createRegisterAccountHandler(
  deps: RegisterAccountDeps,
): RegisterAccountFn {
  return (input) => registerAccount(deps, input);
}

export type SignInFn = (input: Parameters<typeof signIn>[1]) => ReturnType<typeof signIn>;

export function createSignInHandler(deps: SignInDeps): SignInFn {
  return (input) => signIn(deps, input);
}

export type SignOutFn = (input: Parameters<typeof signOut>[1]) => ReturnType<typeof signOut>;

export function createSignOutHandler(deps: SignOutDeps): SignOutFn {
  return (input) => signOut(deps, input);
}