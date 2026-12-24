import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";

import * as schema from "./schema.js";

export type DrizzleDb = ReturnType<typeof createDrizzleClient>;

/** Drizzle executor passed to nested `transaction` callbacks (same surface as root db for queries). */
export type DrizzleTransaction = Parameters<
  Parameters<DrizzleDb["transaction"]>[0]
>[0];

export type DrizzleExecutor = DrizzleDb | DrizzleTransaction;

export function createDrizzleClient(databaseUrl: string) {
  const pool = new pg.Pool({ connectionString: databaseUrl });
  return drizzle(pool, { schema });
}