import { eq } from "drizzle-orm";

import type {
  BffSession,
  BffSessionRepository,
  CreateBffSessionInput,
} from "../../../domain/ports/bff-session-repository.js";
import type { Principal } from "../../../domain/principal.js";
import type { DrizzleDb } from "./client.js";
import { accounts, bffSessions } from "./schema.js";

export class DrizzleBffSessionRepository implements BffSessionRepository {
  constructor(private readonly db: DrizzleDb) {}

  async findById(sessionId: string): Promise<BffSession | null> {
    const rows = await this.db
      .select()
      .from(bffSessions)
      .where(eq(bffSessions.id, sessionId))
      .limit(1);
    const row = rows[0];
    if (!row) {
      return null;
    }
    return {
      id: row.id,
      accountId: row.accountId,
      expiresAt: row.expiresAt,
      refreshTokenId: row.refreshTokenId,
    };
  }

  async create(input: CreateBffSessionInput): Promise<BffSession> {
    const rows = await this.db
      .insert(bffSessions)
      .values({
        accountId: input.accountId,
        expiresAt: input.expiresAt,
        refreshTokenId: input.refreshTokenId,
      })
      .returning();
    const row = rows[0];
    if (!row) {
      throw new Error("failed to create session");
    }
    return {
      id: row.id,
      accountId: row.accountId,
      expiresAt: row.expiresAt,
      refreshTokenId: row.refreshTokenId,
    };
  }

  async deleteById(sessionId: string): Promise<void> {
    await this.db.delete(bffSessions).where(eq(bffSessions.id, sessionId));
  }

  async resolvePrincipal(session: BffSession): Promise<Principal | null> {
    const rows = await this.db
      .select()
      .from(accounts)
      .where(eq(accounts.id, session.accountId))
      .limit(1);
    const row = rows[0];
    if (!row) {
      return null;
    }
    return {
      accountId: row.id,
      email: row.email,
      displayName: row.displayName,
    };
  }
}