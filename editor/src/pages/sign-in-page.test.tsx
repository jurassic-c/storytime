import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuthProvider } from "@/auth/auth-context";
import {
  SERVICE_ERROR_COPY,
  SIGN_IN_FAILURE_COPY,
} from "@/lib/auth-api-errors";
import * as authContext from "@/auth/auth-context";
import { RegisterPage } from "@/pages/register-page";
import { SignInPage } from "@/pages/sign-in-page";
import { setupUser } from "@/test/setup-user";

const unsignedEntry = {
  class: ["api"],
  properties: { authenticated: false },
  links: [{ rel: ["self"], href: "/api/" }],
  actions: [
    { name: "login", method: "POST", href: "/api/auth/login" },
    { name: "register", method: "POST", href: "/api/auth/register" },
  ],
};

const signedEntry = {
  class: ["api"],
  properties: { authenticated: true },
  links: [],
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

const navigate = vi.fn();

function mockUnsignedAuth() {
  vi.spyOn(authContext, "useAuth").mockReturnValue({
    status: "unsigned",
    entry: unsignedEntry,
    me: null,
    refreshEntry: vi.fn().mockResolvedValue(undefined),
    setSignedInEntry: vi.fn().mockResolvedValue(undefined),
    signOut: vi.fn().mockResolvedValue(undefined),
    sessionExpiryPending: false,
    acknowledgeSessionExpiry: vi.fn(),
  });
}

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>(
    "react-router-dom",
  );
  return {
    ...actual,
    useNavigate: () => navigate,
  };
});

describe("SignInPage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    navigate.mockClear();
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
        if (url === "/api/auth/login" && init?.method === "POST") {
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
        return Promise.resolve({ ok: false, status: 404 });
      }),
    );
  });

  it("sets the document title and focuses the heading", async () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <SignInPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    await screen.findByRole("heading", { name: /^sign in$/i });
    expect(document.title).toBe("Sign in — Storytime Editor");
    expect(screen.getByRole("heading", { name: /^sign in$/i })).toHaveFocus();
  });

  it("submits credentials via the login action and navigates to stories", async () => {
    mockUnsignedAuth();
    const user = setupUser();
    render(
      <MemoryRouter>
        <SignInPage />
      </MemoryRouter>,
    );

    await screen.findByRole("heading", { name: /^sign in$/i });
    await user.type(screen.getByLabelText(/^email$/i), "author@example.com");
    await user.type(screen.getByLabelText(/^password$/i), "password12");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));

    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith("/stories", { replace: true });
    });
  });

  it("shows sign-in failure as alert without marking password invalid", async () => {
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
        if (url === "/api/auth/login" && init?.method === "POST") {
          return Promise.resolve({
            ok: false,
            status: 401,
            json: async () => ({
              properties: { message: "Invalid email or password" },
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
          <SignInPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    await screen.findByRole("heading", { name: /^sign in$/i });
    await user.type(screen.getByLabelText(/^email$/i), "nobody@example.com");
    await user.type(screen.getByLabelText(/^password$/i), "wrongpass1");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(SIGN_IN_FAILURE_COPY);
    expect(screen.getByLabelText(/^email$/i)).toHaveValue("nobody@example.com");
    expect(screen.getByLabelText(/^password$/i)).toHaveValue("wrongpass1");
    expect(screen.getByLabelText(/^password$/i)).not.toHaveAttribute("aria-invalid");
    expect(navigate).not.toHaveBeenCalled();
  });

  it("shows service error copy on 503 without clearing email", async () => {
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
        if (url === "/api/auth/login" && init?.method === "POST") {
          return Promise.resolve({
            ok: false,
            status: 503,
            json: async () => ({
              properties: { message: "Service unavailable" },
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
          <SignInPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    await screen.findByRole("heading", { name: /^sign in$/i });
    await user.type(screen.getByLabelText(/^email$/i), "author@example.com");
    await user.type(screen.getByLabelText(/^password$/i), "password12");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(SERVICE_ERROR_COPY);
    expect(screen.getByLabelText(/^email$/i)).toHaveValue("author@example.com");
    expect(navigate).not.toHaveBeenCalled();
  });

  it("sets aria-busy on the gate main while submitting", async () => {
    let resolveLogin: (value: unknown) => void = () => {};
    const loginPromise = new Promise((resolve) => {
      resolveLogin = resolve;
    });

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
        if (url === "/api/auth/login" && init?.method === "POST") {
          return loginPromise;
        }
        if (url === "/api/me") {
          return Promise.resolve({
            ok: true,
            json: async () => meDocument,
          });
        }
        return Promise.resolve({ ok: false, status: 404 });
      }),
    );

    mockUnsignedAuth();
    const user = setupUser();
    render(
      <MemoryRouter>
        <SignInPage />
      </MemoryRouter>,
    );

    await screen.findByRole("heading", { name: /^sign in$/i });
    await user.type(screen.getByLabelText(/^email$/i), "author@example.com");
    await user.type(screen.getByLabelText(/^password$/i), "password12");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));

    expect(await screen.findByText(/signing you in/i)).toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveAttribute("aria-busy", "true");

    resolveLogin({
      ok: true,
      json: async () => signedEntry,
    });

    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith("/stories", { replace: true });
    });
  });

  it("ignores duplicate submit while a login request is in flight", async () => {
    let resolveLogin: (value: unknown) => void = () => {};
    const loginPromise = new Promise((resolve) => {
      resolveLogin = resolve;
    });
    const fetchMock = vi.fn().mockImplementation(
      (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url === "/api/" && (!init || init.method === undefined)) {
          return Promise.resolve({
            ok: true,
            json: async () => unsignedEntry,
          });
        }
        if (url === "/api/auth/login" && init?.method === "POST") {
          return loginPromise;
        }
        if (url === "/api/me") {
          return Promise.resolve({
            ok: true,
            json: async () => meDocument,
          });
        }
        return Promise.resolve({ ok: false, status: 404 });
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    mockUnsignedAuth();
    const user = setupUser();
    render(
      <MemoryRouter>
        <SignInPage />
      </MemoryRouter>,
    );

    await screen.findByRole("heading", { name: /^sign in$/i });
    await user.type(screen.getByLabelText(/^email$/i), "author@example.com");
    await user.type(screen.getByLabelText(/^password$/i), "password12");

    const submit = screen.getByRole("button", { name: /^sign in$/i });
    await user.click(submit);
    await user.click(submit);

    const loginCalls = fetchMock.mock.calls.filter(
      ([url, init]) =>
        String(url) === "/api/auth/login" && init?.method === "POST",
    );
    expect(loginCalls).toHaveLength(1);

    resolveLogin({
      ok: true,
      json: async () => signedEntry,
    });
    await vi.waitFor(() => expect(navigate).toHaveBeenCalled());
  });

  it("switches to register with register page title and focused heading", async () => {
    const user = setupUser();
    render(
      <MemoryRouter initialEntries={["/sign-in"]}>
        <AuthProvider>
          <Routes>
            <Route path="/sign-in" element={<SignInPage />} />
            <Route path="/register" element={<RegisterPage />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    );

    await screen.findByRole("heading", { name: /^sign in$/i });
    await user.click(screen.getByRole("link", { name: /create an account/i }));

    await screen.findByRole("heading", { name: /create your account/i });
    expect(document.title).toBe("Create account — Storytime Editor");
    expect(screen.getByRole("heading", { name: /create your account/i })).toHaveFocus();
  });
});