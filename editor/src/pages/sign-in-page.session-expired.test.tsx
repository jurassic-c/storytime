import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { SESSION_EXPIRED_COPY } from "@/lib/auth-copy";
import { SignInPage } from "@/pages/sign-in-page";

vi.mock("@/auth/auth-context", async () => {
  const actual = await vi.importActual<typeof import("@/auth/auth-context")>(
    "@/auth/auth-context",
  );
  return {
    ...actual,
    useAuth: () => ({
      status: "unsigned",
      entry: {
        class: ["api"],
        properties: { authenticated: false },
        links: [],
        actions: [{ name: "login", method: "POST", href: "/api/auth/login" }],
      },
      me: null,
      refreshEntry: vi.fn(),
      setSignedInEntry: vi.fn(),
      signOut: vi.fn(),
      sessionExpiryPending: true,
      acknowledgeSessionExpiry,
    }),
  };
});

const acknowledgeSessionExpiry = vi.fn();

describe("SignInPage session expired", () => {
  it("shows session expired info when expired=1 is present", () => {
    render(
      <MemoryRouter initialEntries={["/sign-in?expired=1"]}>
        <Routes>
          <Route path="/sign-in" element={<SignInPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole("status")).toHaveTextContent(SESSION_EXPIRED_COPY);
  });

  it("acknowledges session expiry after landing with expired=1", async () => {
    acknowledgeSessionExpiry.mockClear();
    render(
      <MemoryRouter initialEntries={["/sign-in?expired=1"]}>
        <Routes>
          <Route path="/sign-in" element={<SignInPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(acknowledgeSessionExpiry).toHaveBeenCalledTimes(1);
    });
  });
});