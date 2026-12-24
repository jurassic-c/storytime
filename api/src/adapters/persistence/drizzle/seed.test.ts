import { describe, expect, it, vi } from "vitest";

import { FakePasswordHasher } from "../../auth/fake-password-hasher.js";
import { runAuthSeedHooks } from "./seed.js";

function createSelectChain(limitResult: unknown[]) {
  return {
    from: vi.fn().mockReturnValue({
      where: vi.fn().mockReturnValue({
        limit: vi.fn().mockResolvedValue(limitResult),
      }),
    }),
  };
}

describe("runAuthSeedHooks", () => {
  it("inserts oauth BFF client when missing", async () => {
    const insertValues = vi.fn().mockResolvedValue(undefined);
    const db = {
      select: vi
        .fn()
        .mockReturnValueOnce(createSelectChain([]))
        .mockReturnValueOnce(createSelectChain([])),
      insert: vi.fn().mockReturnValue({
        values: insertValues,
      }),
      transaction: vi.fn(async (fn: (tx: unknown) => Promise<void>) => {
        const tx = {
          insert: vi.fn().mockReturnValue({
            values: vi.fn().mockReturnValue({
              returning: vi.fn().mockResolvedValue([{ id: "account-uuid" }]),
            }),
          }),
        };
        await fn(tx);
      }),
    };

    await runAuthSeedHooks(db as never, {
      authIssuer: "http://localhost:8080/api",
      passwordHasher: new FakePasswordHasher(),
    });

    expect(insertValues).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "storytime-bff",
        name: "Storytime BFF",
      }),
    );
  });

  it("inserts bootstrap account when env account is missing", async () => {
    const txInsertValues = vi
      .fn()
      .mockReturnValueOnce({
        returning: vi
          .fn()
          .mockResolvedValue([{ id: "account-uuid" }]),
      })
      .mockResolvedValueOnce(undefined);

    const tx = {
      insert: vi.fn().mockReturnValue({
        values: txInsertValues,
      }),
    };

    const db = {
      select: vi
        .fn()
        .mockReturnValueOnce(createSelectChain([{ id: "storytime-bff" }]))
        .mockReturnValueOnce(createSelectChain([])),
      insert: vi.fn(),
      transaction: vi.fn(async (fn: (tx: unknown) => Promise<void>) => fn(tx)),
    };

    vi.stubEnv("BOOTSTRAP_USER_EMAIL", "admin@storytime.local");
    vi.stubEnv("BOOTSTRAP_USER_PASSWORD", "changeme-dev-only");

    await runAuthSeedHooks(db as never, {
      authIssuer: "http://localhost:8080/api",
      passwordHasher: new FakePasswordHasher(),
    });

    expect(db.transaction).toHaveBeenCalled();
    expect(txInsertValues).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "admin@storytime.local",
        issuer: "http://localhost:8080/api",
      }),
    );
    expect(txInsertValues).toHaveBeenCalledWith(
      expect.objectContaining({
        accountId: "account-uuid",
        passwordHash: "fake:changeme-dev-only",
      }),
    );
  });

  it("skips bootstrap insert when account already exists", async () => {
    const db = {
      select: vi
        .fn()
        .mockReturnValueOnce(createSelectChain([{ id: "storytime-bff" }]))
        .mockReturnValueOnce(createSelectChain([{ id: "existing-account" }])),
      insert: vi.fn(),
      transaction: vi.fn(),
    };

    await runAuthSeedHooks(db as never, {
      authIssuer: "http://localhost:8080/api",
      passwordHasher: new FakePasswordHasher(),
    });

    expect(db.transaction).not.toHaveBeenCalled();
    expect(db.insert).not.toHaveBeenCalled();
  });
});