import { render, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

const acknowledgeSessionExpiry = vi.fn();

vi.mock("@/auth/auth-context", () => ({
  useAuth: () => ({
    sessionExpiryPending: true,
    acknowledgeSessionExpiry,
  }),
}));

import { AuthSessionRouting } from "./auth-session-routing.js";

function LocationProbe() {
  const location = useLocation();
  return (
    <span data-testid="location">
      {location.pathname}
      {location.search}
    </span>
  );
}

describe("AuthSessionRouting", () => {
  it("navigates to sign-in with expired query without clearing expiry before redirect", async () => {
    render(
      <MemoryRouter initialEntries={["/stories"]}>
        <Routes>
          <Route
            path="*"
            element={
              <>
                <AuthSessionRouting />
                <LocationProbe />
              </>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(document.querySelector("[data-testid='location']")?.textContent).toBe(
        "/sign-in?expired=1",
      );
    });
    expect(acknowledgeSessionExpiry).not.toHaveBeenCalled();
  });
});