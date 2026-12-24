import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthProvider } from "@/auth/auth-context";
import { AppRoutes } from "@/routes/app-routes";

const unsignedEntry = {
  class: ["api"],
  properties: { authenticated: false },
  links: [],
  actions: [
    { name: "login", method: "POST", href: "/api/auth/login" },
    { name: "register", method: "POST", href: "/api/auth/register" },
  ],
};

describe("AppRoutes workspace guard", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => unsignedEntry,
      }),
    );
  });

  it("redirects unsigned users away from nested story workspace routes", async () => {
    render(
      <MemoryRouter initialEntries={["/stories/story-1"]}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByRole("heading", { name: /sign in/i })).toBeInTheDocument();
  });

  it("redirects unsigned users away from scene beat workspace child route", async () => {
    render(
      <MemoryRouter initialEntries={["/stories/story-1/scenes/scene-1/beats"]}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByRole("heading", { name: /sign in/i })).toBeInTheDocument();
  });
});