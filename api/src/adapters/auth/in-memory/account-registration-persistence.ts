import { EmailTakenError } from "../../../application/register-errors.js";
import type {
  Account,
  AccountRepository,
} from "../../../domain/ports/account-repository.js";
import type {
  AccountRegistrationPersistence,
  CreateAccountWithCredentialInput,
} from "../../../domain/ports/account-registration-persistence.js";
import type { CredentialRepository } from "../../../domain/ports/credential-repository.js";

export class InMemoryAccountRegistrationPersistence
  implements AccountRegistrationPersistence
{
  constructor(
    private readonly accountRepository: AccountRepository,
    private readonly credentialRepository: CredentialRepository,
  ) {}

  async createAccountWithCredential(
    input: CreateAccountWithCredentialInput,
  ): Promise<Account> {
    const normalizedEmail = input.email.toLowerCase();
    if (await this.accountRepository.existsByEmail(normalizedEmail)) {
      throw new EmailTakenError();
    }

    const account = await this.accountRepository.create({
      issuer: input.issuer,
      subject: "",
      email: normalizedEmail,
      displayName: input.displayName,
    });
    await this.credentialRepository.saveHash(account.id, input.passwordHash);
    return account;
  }
}