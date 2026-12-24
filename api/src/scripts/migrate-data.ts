import { createDrizzleClient } from "../adapters/persistence/drizzle/client.js";
import { runDataMigrations } from "../adapters/persistence/drizzle/run-data-migrations.js";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is required for data migrations");
  process.exit(1);
}

const db = createDrizzleClient(databaseUrl);
await runDataMigrations(db);