import { describe, expect, it, vi } from "vitest";

import {
  shouldRunStartupMigrate,
  waitForDatabase,
  runStartupMigrations,
  defaultPgConnect,
} from "./startup-migrate-logic.js";

describe("shouldRunStartupMigrate", () => {
  it("skips when DATABASE_URL is unset", () => {
    expect(shouldRunStartupMigrate(undefined, ["pnpm", "dev"])).toBe(false);
    expect(shouldRunStartupMigrate("", ["pnpm", "start"])).toBe(false);
    expect(shouldRunStartupMigrate("   ", ["pnpm", "dev"])).toBe(false);
  });

  it("runs for dev and start server commands", () => {
    const url = "postgresql://u:p@postgres:5432/db";
    expect(shouldRunStartupMigrate(url, ["pnpm", "dev"])).toBe(true);
    expect(shouldRunStartupMigrate(url, ["pnpm", "start"])).toBe(true);
    expect(shouldRunStartupMigrate(url, ["tsx", "src/main.ts"])).toBe(true);
  });

  it("skips non-serving commands", () => {
    const url = "postgresql://u:p@postgres:5432/db";
    expect(shouldRunStartupMigrate(url, ["pnpm", "test"])).toBe(false);
    expect(shouldRunStartupMigrate(url, ["pnpm", "typecheck"])).toBe(false);
    expect(shouldRunStartupMigrate(url, ["pnpm", "install"])).toBe(false);
    expect(shouldRunStartupMigrate(url, ["pnpm", "db:migrate"])).toBe(false);
    expect(shouldRunStartupMigrate(url, ["pnpm", "db:generate"])).toBe(false);
  });
});

describe("waitForDatabase", () => {
  it("retries until connect succeeds", async () => {
    const connect = vi
      .fn()
      .mockRejectedValueOnce(new Error("ECONNREFUSED"))
      .mockRejectedValueOnce(new Error("ECONNREFUSED"))
      .mockResolvedValueOnce(undefined);

    await waitForDatabase("postgresql://u:p@postgres:5432/db", connect, {
      maxAttempts: 5,
      delayMs: 1,
    });

    expect(connect).toHaveBeenCalledTimes(3);
  });

  it("fails closed after max attempts", async () => {
    const connect = vi.fn().mockRejectedValue(new Error("ECONNREFUSED"));

    await expect(
      waitForDatabase("postgresql://u:p@postgres:5432/db", connect, {
        maxAttempts: 3,
        delayMs: 1,
      }),
    ).rejects.toThrow(/Postgres was not ready after 3 attempts/);

    expect(connect).toHaveBeenCalledTimes(3);
  });
});

describe("runStartupMigrations", () => {
  it("invokes db:migrate after database is ready", async () => {
    const connect = vi.fn().mockResolvedValue(undefined);
    const runMigrate = vi.fn().mockResolvedValue(undefined);

    await runStartupMigrations("postgresql://u:p@postgres:5432/db", {
      connect,
      runMigrate,
      maxAttempts: 2,
      delayMs: 1,
    });

    expect(connect).toHaveBeenCalled();
    expect(runMigrate).toHaveBeenCalledTimes(1);
  });

  it("retries migrate when migrate fails then succeeds", async () => {
    const connect = vi.fn().mockResolvedValue(undefined);
    const runMigrate = vi
      .fn()
      .mockRejectedValueOnce(new Error("relation does not exist"))
      .mockResolvedValueOnce(undefined);

    await runStartupMigrations("postgresql://u:p@postgres:5432/db", {
      connect,
      runMigrate,
      maxAttempts: 3,
      delayMs: 1,
    });

    expect(runMigrate).toHaveBeenCalledTimes(2);
  });

  it("fails closed when migrate never succeeds", async () => {
    const connect = vi.fn().mockResolvedValue(undefined);
    const runMigrate = vi.fn().mockRejectedValue(new Error("migrate failed"));

    await expect(
      runStartupMigrations("postgresql://u:p@postgres:5432/db", {
        connect,
        runMigrate,
        maxAttempts: 2,
        delayMs: 1,
      }),
    ).rejects.toThrow(/db:migrate failed after 2 attempts/);
  });
});

describe("defaultPgConnect", () => {
  it("rejects invalid urls quickly", async () => {
    await expect(defaultPgConnect("not-a-url")).rejects.toThrow();
  });
});