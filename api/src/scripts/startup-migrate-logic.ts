import { spawn } from "node:child_process";
import pg from "pg";

const { Client } = pg;

export type PgConnect = (databaseUrl: string) => Promise<void>;

export const defaultMaxAttempts = 30;
export const defaultDelayMs = 2_000;

const NON_SERVING_PNPM_COMMANDS = new Set([
  "test",
  "typecheck",
  "install",
  "db:migrate",
  "db:generate",
]);

export function shouldRunStartupMigrate(
  databaseUrl: string | undefined,
  commandArgv: string[],
): boolean {
  if (!databaseUrl?.trim()) {
    return false;
  }

  if (commandArgv.length === 0) {
    return true;
  }

  if (commandArgv[0] === "pnpm" && commandArgv[1]) {
    return !NON_SERVING_PNPM_COMMANDS.has(commandArgv[1]);
  }

  return true;
}

export async function defaultPgConnect(databaseUrl: string): Promise<void> {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  await client.end();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function waitForDatabase(
  databaseUrl: string,
  connect: PgConnect,
  options: { maxAttempts?: number; delayMs?: number } = {},
): Promise<void> {
  const maxAttempts = options.maxAttempts ?? defaultMaxAttempts;
  const delayMs = options.delayMs ?? defaultDelayMs;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      await connect(databaseUrl);
      return;
    } catch (error) {
      lastError = error;
      if (attempt < maxAttempts) {
        await sleep(delayMs);
      }
    }
  }

  const detail =
    lastError instanceof Error ? lastError.message : String(lastError);
  throw new Error(
    `Postgres was not ready after ${maxAttempts} attempts: ${detail}`,
  );
}

export function runDbMigrateCommand(): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn("pnpm", ["db:migrate"], {
      stdio: "inherit",
      env: process.env,
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`pnpm db:migrate exited with code ${code ?? "unknown"}`));
      }
    });
  });
}

export async function runStartupMigrations(
  databaseUrl: string,
  deps: {
    connect?: PgConnect;
    runMigrate?: () => Promise<void>;
    maxAttempts?: number;
    delayMs?: number;
  } = {},
): Promise<void> {
  const connect = deps.connect ?? defaultPgConnect;
  const runMigrate = deps.runMigrate ?? runDbMigrateCommand;
  const maxAttempts = deps.maxAttempts ?? defaultMaxAttempts;
  const delayMs = deps.delayMs ?? defaultDelayMs;

  await waitForDatabase(databaseUrl, connect, { maxAttempts, delayMs });

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      await runMigrate();
      return;
    } catch (error) {
      lastError = error;
      if (attempt < maxAttempts) {
        await sleep(delayMs);
      }
    }
  }

  const detail =
    lastError instanceof Error ? lastError.message : String(lastError);
  throw new Error(`db:migrate failed after ${maxAttempts} attempts: ${detail}`);
}