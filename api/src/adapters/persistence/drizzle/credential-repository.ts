import { eq } from "drizzle-orm";

import type { CredentialRepository } from "../../../domain/ports/credential-repository.js";
import type { DrizzleDb } from "./client.js";
import { accountCredentials } from "./schema.js";

export class DrizzleCredentialRepository implements CredentialRepository {
  constructor(private readonly db: DrizzleDb) {}

  async saveHash(accountId: string, passwordHash: string): Promise<void> {
    await this.db
      .insert(accountCredentials)
      .values({
        accountId,
        passwordHash,
      })
      .onConflictDoUpdate({
        target: accountCredentials.accountId,
        set: {
          passwordHash,
          updatedAt: new Date(),
        },
      });
  }

  async getPasswordHash(accountId: string): Promise<string | null> {
    const rows = await this.db
      .select({ passwordHash: accountCredentials.passwordHash })
      .from(accountCredentials)
      .where(eq(accountCredentials.accountId, accountId))
      .limit(1);
    return rows[0]?.passwordHash ?? null;
  }
}