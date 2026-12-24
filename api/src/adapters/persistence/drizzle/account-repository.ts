import { eq } from "drizzle-orm";

import type {
  Account,
  AccountRepository,
  CreateAccountInput,
} from "../../../domain/ports/account-repository.js";
import type { DrizzleDb } from "./client.js";
import { accounts } from "./schema.js";

export class DrizzleAccountRepository implements AccountRepository {
  constructor(private readonly db: DrizzleDb) {}

  async existsByEmail(email: string): Promise<boolean> {
    const normalized = email.toLowerCase();
    const rows = await this.db
      .select({ id: accounts.id })
      .from(accounts)
      .where(eq(accounts.email, normalized))
      .limit(1);
    return rows.length > 0;
  }

  async create(input: CreateAccountInput): Promise<Account> {
    const normalizedEmail = input.email.toLowerCase();
    const accountId = crypto.randomUUID();
    const subject = input.subject.trim() === "" ? accountId : input.subject;
    const rows = await this.db
      .insert(accounts)
      .values({
        id: accountId,
        issuer: input.issuer,
        subject,
        email: normalizedEmail,
        displayName: input.displayName,
      })
      .returning();
    const row = rows[0];
    if (!row) {
      throw new Error("failed to create account");
    }
    return {
      id: row.id,
      issuer: row.issuer,
      subject: row.subject,
      email: row.email,
      displayName: row.displayName,
      createdAt: row.createdAt,
    };
  }

  async findByEmail(email: string): Promise<Account | null> {
    const normalized = email.toLowerCase();
    const rows = await this.db
      .select()
      .from(accounts)
      .where(eq(accounts.email, normalized))
      .limit(1);
    const row = rows[0];
    if (!row) {
      return null;
    }
    return {
      id: row.id,
      issuer: row.issuer,
      subject: row.subject,
      email: row.email,
      displayName: row.displayName,
      createdAt: row.createdAt,
    };
  }

  async findById(id: string): Promise<Account | null> {
    const rows = await this.db
      .select()
      .from(accounts)
      .where(eq(accounts.id, id))
      .limit(1);
    const row = rows[0];
    if (!row) {
      return null;
    }
    return {
      id: row.id,
      issuer: row.issuer,
      subject: row.subject,
      email: row.email,
      displayName: row.displayName,
      createdAt: row.createdAt,
    };
  }
}