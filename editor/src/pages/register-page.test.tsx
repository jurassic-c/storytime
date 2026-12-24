import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthProvider } from "@/auth/auth-context";
import {
  REGISTER_EMAIL_TAKEN_PREFIX,
  REGISTER_GENERIC_FAILURE_COPY,
} from "@/lib/auth-api-errors";
import { RegisterPage } from "@/pages/register-page";
import { setupUser } from "@/test/setup-user";

const unsignedEntry = {
  class: ["api"],
  properties: { authenticated: false },
  links: [{ rel: ["self"], href: "/api/" }],
  actions: [
    {
      name: "register",
      method: "POST",
      href: "/api/auth/register",
    },
  ],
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

describe("RegisterPage", () => {
  beforeEach(() => {
    navigate.mockClear();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => unsignedEntry,
      }),
    );
  });

  // Form page mount plus validation submit; remaining time is render and assertion waits.
  it("shows client validation for required fields and password mismatch", async () => {
    const user = setupUser();
    render(
      <MemoryRouter>
        <AuthProvider>
          <RegisterPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    await screen.findByRole("heading", { name: /create your account/i });
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(await screen.findByText("Email is required")).toBeInTheDocument();
    expect(screen.getByText("Password is required")).toBeInTheDocument();
    expect(screen.getByText("Confirm password is required")).toBeInTheDocument();

    await user.type(screen.getByLabelText(/^email$/i), "author@example.com");
    await user.type(screen.getByLabelText(/^password$/i), "password12");
    await user.type(screen.getByLabelText(/confirm password/i), "mismatch12");
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(screen.getByText(/passwords do not match/i)).toBeInTheDocument();
  });

  it("shows email-taken field message with Sign in link on 409", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url === "/api/" && (!init || init.method === undefined)) {
          return Promise.resolve({
            ok: true,
            json: async () => unsignedEntry,
          });
        }
        if (url === "/api/auth/register" && init?.method === "POST") {
          return Promise.resolve({
            ok: false,
            status: 409,
            json: async () => ({
              properties: {
                message: "email already registered",
                fields: { email: "An account with this email already exists" },
              },
            }),
          });
        }
        return Promise.resolve({ ok: false, status: 404 });
      }),
    );

    const user = setupUser();
    render(
      <MemoryRouter>
        <AuthProvider>
          <RegisterPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    await screen.findByRole("heading", { name: /create your account/i });
    await user.type(screen.getByLabelText(/^email$/i), "dup@example.com");
    await user.type(screen.getByLabelText(/^password$/i), "password12");
    await user.type(screen.getByLabelText(/confirm password/i), "password12");
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      REGISTER_GENERIC_FAILURE_COPY,
    );
    expect(screen.getByText(REGISTER_EMAIL_TAKEN_PREFIX, { exact: false })).toBeInTheDocument();
    const emailError = document.getElementById("register-email-error");
    expect(emailError).toBeTruthy();
    expect(
      within(emailError as HTMLElement).getByRole("link", { name: /^sign in$/i }),
    ).toHaveAttribute("href", "/sign-in");
    expect(navigate).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/^email$/i)).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText(/^email$/i)).toHaveValue("dup@example.com");
    expect(screen.getByLabelText(/^password$/i)).toHaveValue("password12");
    expect(screen.getByLabelText(/confirm password/i)).toHaveValue("password12");
  });
});