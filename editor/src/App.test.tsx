import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as authContext from "@/auth/auth-context";
import { AuthProvider } from "@/auth/auth-context";
import { StoriesShellPage } from "@/pages/stories-shell-page";
import { AppRoutes } from "@/routes/app-routes";

const unsignedEntry = {
  class: ["api"],
  properties: { name: "storytime-api", authenticated: false },
  links: [{ rel: ["self"], href: "/api/" }],
  actions: [
    {
      name: "login",
      method: "POST",
      href: "/api/auth/login",
    },
    {
      name: "register",
      method: "POST",
      href: "/api/auth/register",
    },
  ],
};

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe("auth gate (unsigned)", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => unsignedEntry,
      }),
    );
  });

  it("shows sign-in gate at / without React Flow or authoring chrome", async () => {
    renderAt("/");
    expect(await screen.findByRole("heading", { name: /sign in/i })).toBeInTheDocument();
    expect(document.querySelector(".react-flow")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /new story/i })).not.toBeInTheDocument();
    expect(document.querySelector("main.gate-page")).toBeInTheDocument();
  });

  it("shows sign-in gate at /stories without graph chrome", async () => {
    renderAt("/stories");
    expect(await screen.findByRole("heading", { name: /sign in/i })).toBeInTheDocument();
    expect(document.querySelector(".react-flow")).not.toBeInTheDocument();
  });
});

describe("StoriesShellPage", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          class: ["story-collection"],
          properties: { count: 0, items: [] },
          links: [],
          actions: [
            { name: "createStory", method: "POST", href: "/api/stories" },
          ],
        }),
      }),
    );
    vi.spyOn(authContext, "useAuth").mockReturnValue({
      status: "signed-in",
      entry: null,
      me: {
        class: ["user"],
        properties: {
          id: "user-1",
          email: "author@example.com",
          displayName: "Alex",
        },
        links: [],
        actions: [],
      },
      refreshEntry: vi.fn().mockResolvedValue(undefined),
      setSignedInEntry: vi.fn().mockResolvedValue(undefined),
      signOut: vi.fn().mockResolvedValue(undefined),
      sessionExpiryPending: false,
      acknowledgeSessionExpiry: vi.fn(),
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("does not mount React Flow", async () => {
    render(
      <MemoryRouter>
        <StoriesShellPage />
      </MemoryRouter>,
    );
    await screen.findByText(/you don’t have any stories yet/i);
    expect(document.querySelector(".react-flow")).not.toBeInTheDocument();
  });
});
