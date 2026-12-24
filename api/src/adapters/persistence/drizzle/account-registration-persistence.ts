import { EmailTakenError } from "../../../application/register-errors.js";
import type { Account } from "../../../domain/ports/account-repository.js";
import type {
  AccountRegistrationPersistence,
  CreateAccountWithCredentialInput,
} from "../../../domain/ports/account-registration-persistence.js";
import type { DrizzleDb } from "./client.js";
import { isUniqueViolation } from "./postgres-errors.js";
import { accountCredentials, accounts } from "./schema.js";

export class DrizzleAccountRegistrationPersistence
  implements AccountRegistrationPersistence
{
  constructor(private readonly db: DrizzleDb) {}

  async createAccountWithCredential(
    input: CreateAccountWithCredentialInput,
  ): Promise<Account> {
    const normalizedEmail = input.email.toLowerCase();
    const accountId = crypto.randomUUID();

    try {
      return await this.db.transaction(async (tx) => {
        const rows = await tx
          .insert(accounts)
          .values({
            id: accountId,
            issuer: input.issuer,
            subject: accountId,
            email: normalizedEmail,
            displayName: input.displayName,
          })
          .returning();
        const row = rows[0];
        if (!row) {
          throw new Error("failed to create account");
        }

        await tx.insert(accountCredentials).values({
          accountId: row.id,
          passwordHash: input.passwordHash,
        });

        return {
          id: row.id,
          issuer: row.issuer,
          subject: row.subject,
          email: row.email,
          displayName: row.displayName,
          createdAt: row.createdAt,
        };
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new EmailTakenError();
      }
      throw error;
    }
  }
}