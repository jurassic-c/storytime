import { describe, expect, it } from "vitest";

import { validateNewAttributeMachineName } from "./definition-validation.js";

describe("validateNewAttributeMachineName", () => {
  it("includes Character in kind labels for duplicate messages", () => {
    const result = validateNewAttributeMachineName("character", "resolve", ["resolve"]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toMatch(/Character/i);
    }
  });

  it("includes Location in kind labels for duplicate messages", () => {
    const result = validateNewAttributeMachineName("location", "capacity", ["capacity"]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toMatch(/Location/i);
    }
  });
});