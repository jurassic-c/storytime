import {
  runStartupMigrations,
  shouldRunStartupMigrate,
} from "./startup-migrate-logic.js";

const args = process.argv.slice(2);
const dashDashIndex = args.indexOf("--");
const commandArgv = dashDashIndex >= 0 ? args.slice(dashDashIndex + 1) : args;

const databaseUrl = process.env.DATABASE_URL;

if (!shouldRunStartupMigrate(databaseUrl, commandArgv)) {
  process.exit(0);
}

await runStartupMigrations(databaseUrl!);