import { render, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthProvider } from "@/auth/auth-context";

describe("auth token storage (BR-06)", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          class: ["api"],
          properties: { authenticated: false },
          links: [],
          actions: [],
        }),
      }),
    );
  });

  it("does not write provider access or refresh tokens to web storage", async () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <span>child</span>
        </AuthProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(localStorage.length).toBe(0);
      expect(sessionStorage.length).toBe(0);
    });
  });
});
