/** @vitest-environment node */
import { describe, expect, it } from "vitest";

import { AuthApiError, authErrorFromResponse } from "@/lib/auth-api-errors";

function mockResponse(status: number, body?: unknown): Response {
  return {
    status,
    json: async () => body,
  } as Response;
}

describe("authErrorFromResponse", () => {
  it("maps login 401 to invalid_credentials", async () => {
    const error = await authErrorFromResponse(mockResponse(401, {}), "login");
    expect(error).toBeInstanceOf(AuthApiError);
    expect(error.kind).toBe("invalid_credentials");
  });

  it("maps register 409 to email_taken with fields", async () => {
    const error = await authErrorFromResponse(
      mockResponse(409, {
        properties: {
          fields: { email: "An account with this email already exists" },
        },
      }),
      "register",
    );
    expect(error.kind).toBe("email_taken");
    expect(error.fields?.email).toContain("already exists");
  });

  it("maps 503 to service for login", async () => {
    const error = await authErrorFromResponse(mockResponse(503), "login");
    expect(error.kind).toBe("service");
  });
});