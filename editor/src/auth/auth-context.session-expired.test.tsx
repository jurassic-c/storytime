import { fireEvent, render, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AuthProvider, useAuth } from "@/auth/auth-context";

const signedEntry = {
  class: ["api"],
  properties: { authenticated: true },
  links: [{ rel: ["self"], href: "/api/" }],
  actions: [{ name: "signOut", method: "POST", href: "/api/auth/sign-out" }],
};

const meDocument = {
  class: ["user"],
  properties: {
    id: "user-1",
    email: "author@example.com",
    displayName: "Author",
  },
  links: [],
  actions: [],
};

const unsignedEntryExpired = {
  class: ["api"],
  properties: {
    authenticated: false,
    sessionExpired: true,
  },
  links: [{ rel: ["self"], href: "/api/" }],
  actions: [{ name: "login", method: "POST", href: "/api/auth/login" }],
};

function Probe() {
  const { status, sessionExpiryPending, refreshEntry } = useAuth();
  return (
    <>
      <span data-testid="status">{status}</span>
      <span data-testid="pending">{String(sessionExpiryPending)}</span>
      <button type="button" onClick={() => void refreshEntry()}>
        refresh
      </button>
    </>
  );
}

function stubFetchByUrl(
  routes: Record<string, () => Promise<{ ok: boolean; status?: number; json?: () => unknown }>>,
) {
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      const handler = routes[url];
      if (!handler) {
        return Promise.resolve({ ok: false, status: 404 });
      }
      return handler();
    }),
  );
}

describe("AuthProvider session expiry", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  it("clears signed-in state and flags session expiry when entry reports sessionExpired", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => unsignedEntryExpired,
      }),
    );

    const { getByTestId } = render(
      <MemoryRouter>
        <AuthProvider>
          <Probe />
        </AuthProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(getByTestId("status").textContent).toBe("unsigned");
      expect(getByTestId("pending").textContent).toBe("true");
    });
  });

  it("does not flag session expiry when GET /me fails with a non-401 error", async () => {
    stubFetchByUrl({
      "/api/": async () => ({
        ok: true,
        json: async () => signedEntry,
      }),
      "/api/me": async () => ({ ok: false, status: 503 }),
    });

    const { getByTestId } = render(
      <MemoryRouter>
        <AuthProvider>
          <Probe />
        </AuthProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(getByTestId("status").textContent).toBe("unsigned");
      expect(getByTestId("pending").textContent).toBe("false");
    });
  });

  it("does not flag session expiry when GET /me fails due to a network error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/") {
          return Promise.resolve({
            ok: true,
            json: async () => signedEntry,
          });
        }
        if (url === "/api/me") {
          return Promise.reject(new TypeError("Failed to fetch"));
        }
        return Promise.resolve({ ok: false, status: 404 });
      }),
    );

    const { getByTestId } = render(
      <MemoryRouter>
        <AuthProvider>
          <Probe />
        </AuthProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(getByTestId("status").textContent).toBe("unsigned");
      expect(getByTestId("pending").textContent).toBe("false");
    });
  });

  it("flags session expiry when GET /me returns 401 while signed in", async () => {
    let meCalls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/") {
          return Promise.resolve({
            ok: true,
            json: async () => signedEntry,
          });
        }
        if (url === "/api/me") {
          meCalls += 1;
          if (meCalls === 1) {
            return Promise.resolve({
              ok: true,
              json: async () => meDocument,
            });
          }
          return Promise.resolve({ ok: false, status: 401 });
        }
        return Promise.resolve({ ok: false, status: 404 });
      }),
    );

    const { getByTestId, getByRole } = render(
      <MemoryRouter>
        <AuthProvider>
          <Probe />
        </AuthProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(getByTestId("status").textContent).toBe("signed-in");
    });

    fireEvent.click(getByRole("button", { name: "refresh" }));

    await waitFor(() => {
      expect(getByTestId("status").textContent).toBe("unsigned");
      expect(getByTestId("pending").textContent).toBe("true");
    });
  });

  it("flags session expiry when bootstrap GET /me returns 401", async () => {
    stubFetchByUrl({
      "/api/": async () => ({
        ok: true,
        json: async () => signedEntry,
      }),
      "/api/me": async () => ({ ok: false, status: 401 }),
    });

    const { getByTestId } = render(
      <MemoryRouter>
        <AuthProvider>
          <Probe />
        </AuthProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(getByTestId("status").textContent).toBe("unsigned");
      expect(getByTestId("pending").textContent).toBe("true");
    });
  });
});
