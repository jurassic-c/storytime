import type { Account } from "./account-repository.js";

export type CreateAccountWithCredentialInput = {
  issuer: string;
  email: string;
  displayName: string | null;
  passwordHash: string;
};

export interface AccountRegistrationPersistence {
  createAccountWithCredential(
    input: CreateAccountWithCredentialInput,
  ): Promise<Account>;
}