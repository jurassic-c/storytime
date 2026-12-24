import { createHash, randomBytes } from "node:crypto";

import { eq } from "drizzle-orm";

import type {
  IssuedTokens,
  OAuthTokenService,
} from "../../../domain/ports/oauth-token-service.js";
import type { DrizzleDb } from "./client.js";
import { oauthRefreshTokens } from "./schema.js";

const REFRESH_TTL_SECONDS = 60 * 60 * 24 * 30;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export class DrizzleOAuthTokenService implements OAuthTokenService {
  constructor(
    private readonly db: DrizzleDb,
    private readonly clock: { now(): Date },
  ) {}

  async issueTokens(accountId: string, clientId: string): Promise<IssuedTokens> {
    const opaque = randomBytes(32).toString("base64url");
    const expiresAt = new Date(
      this.clock.now().getTime() + REFRESH_TTL_SECONDS * 1000,
    );
    const rows = await this.db
      .insert(oauthRefreshTokens)
      .values({
        tokenHash: hashToken(opaque),
        accountId,
        clientId,
        expiresAt,
      })
      .returning({ id: oauthRefreshTokens.id });
    const row = rows[0];
    if (!row) {
      throw new Error("failed to issue refresh token");
    }
    return { refreshTokenId: row.id };
  }

  async revokeRefreshToken(refreshTokenId: string): Promise<void> {
    await this.db
      .update(oauthRefreshTokens)
      .set({ revokedAt: this.clock.now() })
      .where(eq(oauthRefreshTokens.id, refreshTokenId));
  }
}