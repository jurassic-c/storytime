import { eq } from "drizzle-orm";

import type { PasswordHasher } from "../../../domain/ports/password-hasher.js";
import type { DrizzleDb } from "./client.js";
import { accountCredentials, accounts, oauthClients } from "./schema.js";

const PLACEHOLDER_SECRET_HASH =
  "bff-client-secret-not-used-in-http-v1-placeholder-hash";

export type AuthSeedOptions = {
  authIssuer: string;
  passwordHasher: PasswordHasher;
};

/**
 * Ensures the in-process OAuth BFF client and optional bootstrap operator account exist.
 */
export async function runAuthSeedHooks(
  db: DrizzleDb,
  options: AuthSeedOptions,
): Promise<void> {
  const clientId = process.env.OAUTH_BFF_CLIENT_ID ?? "storytime-bff";
  const existingClient = await db
    .select({ id: oauthClients.id })
    .from(oauthClients)
    .where(eq(oauthClients.id, clientId))
    .limit(1);
  if (existingClient.length === 0) {
    await db.insert(oauthClients).values({
      id: clientId,
      secretHash: PLACEHOLDER_SECRET_HASH,
      name: "Storytime BFF",
    });
  }

  const bootstrapEmail = (
    process.env.BOOTSTRAP_USER_EMAIL ?? "admin@storytime.local"
  ).toLowerCase();
  const bootstrapPassword = process.env.BOOTSTRAP_USER_PASSWORD ?? "changeme-dev-only";
  const bootstrapDisplayName =
    process.env.BOOTSTRAP_USER_DISPLAY_NAME ?? "Storytime Admin";

  const existingAccount = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(eq(accounts.email, bootstrapEmail))
    .limit(1);
  if (existingAccount.length > 0) {
    return;
  }

  const passwordHash = await options.passwordHasher.hash(bootstrapPassword);
  const accountId = crypto.randomUUID();

  await db.transaction(async (tx) => {
    const rows = await tx
      .insert(accounts)
      .values({
        id: accountId,
        issuer: options.authIssuer,
        subject: accountId,
        email: bootstrapEmail,
        displayName: bootstrapDisplayName,
      })
      .returning({ id: accounts.id });
    const row = rows[0];
    if (!row) {
      throw new Error("failed to seed bootstrap account");
    }
    await tx.insert(accountCredentials).values({
      accountId: row.id,
      passwordHash,
    });
  });
}