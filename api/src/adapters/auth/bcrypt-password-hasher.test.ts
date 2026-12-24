import bcrypt from "bcrypt";
import { describe, expect, it } from "vitest";

import { BcryptPasswordHasher } from "./bcrypt-password-hasher.js";

describe("BcryptPasswordHasher", () => {
  it("hashes with bcrypt cost at least 12", async () => {
    // Real bcrypt cost 12 is intentionally slow; this is the single proof that
    // production hashes meet the cost floor. Other auth tests use FakePasswordHasher.
    const hasher = new BcryptPasswordHasher(12);
    const hash = await hasher.hash("password12");
    expect(bcrypt.getRounds(hash)).toBeGreaterThanOrEqual(12);
  });

  it("rejects cost below 12", () => {
    expect(() => new BcryptPasswordHasher(11)).toThrow(/at least 12/i);
  });
});