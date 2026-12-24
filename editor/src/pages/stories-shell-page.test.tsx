import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthProvider } from "@/auth/auth-context";
import { StoriesShellPage } from "@/pages/stories-shell-page";
import { setupUser } from "@/test/setup-user";

const signedEntry = {
  class: ["api"],
  properties: { authenticated: true },
  links: [],
  actions: [{ name: "signOut", method: "POST", href: "/api/auth/sign-out" }],
};

const unsignedEntry = {
  class: ["api"],
  properties: { authenticated: false },
  links: [{ rel: ["self"], href: "/api/" }],
  actions: [],
};

const meDocument = {
  class: ["user"],
  properties: {
    id: "user-1",
    email: "admin@storytime.local",
    displayName: "Storytime Admin",
  },
  links: [],
  actions: [{ name: "signOut", method: "POST", href: "/api/auth/sign-out" }],
};

const navigate = vi.fn();

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>(
    "react-router-dom",
  );
  return {
    ...actual,
    useNavigate: () => navigate,
  };
});

describe("StoriesShellPage sign out", () => {
  beforeEach(() => {
    navigate.mockClear();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url === "/api/" && (!init || init.method === undefined)) {
          return Promise.resolve({
            ok: true,
            json: async () => signedEntry,
          });
        }
        if (url === "/api/me") {
          return Promise.resolve({
            ok: true,
            json: async () => meDocument,
          });
        }
        if (url === "/api/stories" && (!init || init.method === undefined)) {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              class: ["story-collection"],
              properties: { count: 0, items: [] },
              links: [],
              actions: [
                {
                  name: "createStory",
                  method: "POST",
                  href: "/api/stories",
                },
              ],
            }),
          });
        }
        if (url === "/api/auth/sign-out" && init?.method === "POST") {
          return Promise.resolve({
            ok: true,
            json: async () => unsignedEntry,
          });
        }
        return Promise.resolve({ ok: false, status: 404 });
      }),
    );
  });

  it("signs out and returns to the sign-in gate route", async () => {
    const user = setupUser();
    render(
      <MemoryRouter>
        <AuthProvider>
          <StoriesShellPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    await screen.findByText("Storytime Admin");
    await user.click(screen.getByRole("button", { name: /^sign out$/i }));

    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith("/sign-in", { replace: true });
    });
  });
});