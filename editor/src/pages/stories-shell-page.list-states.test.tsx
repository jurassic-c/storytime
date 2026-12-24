import { render, screen, waitFor } from "@testing-library/react";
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

const meDocument = {
  class: ["user"],
  properties: {
    id: "user-1",
    email: "alex@example.com",
    displayName: "Alex",
  },
  links: [],
  actions: [{ name: "signOut", method: "POST", href: "/api/auth/sign-out" }],
};

const createStoryAction = {
  name: "createStory",
  method: "POST",
  href: "/api/stories",
  type: "application/json",
  fields: [{ name: "title", type: "text" }],
};

const emptyStoriesDocument = {
  class: ["story-collection"],
  properties: { count: 0, items: [] },
  links: [{ rel: ["self"], href: "/api/stories" }],
  actions: [createStoryAction],
};

function installFetchMock(options: {
  stories?: "pending" | "ok" | "fail";
  storiesRejectCount?: number;
  storiesResolve?: () => unknown;
}) {
  let storiesCalls = 0;
  let resolveStories: ((value: unknown) => void) | null = null;

  const storiesPromise = new Promise((resolve) => {
    resolveStories = resolve;
  });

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
        storiesCalls += 1;
        if (options.stories === "pending") {
          return storiesPromise;
        }
        if (
          options.stories === "fail" &&
          (options.storiesRejectCount == null ||
            storiesCalls <= options.storiesRejectCount)
        ) {
          return Promise.resolve({ ok: false, status: 500 });
        }
        return Promise.resolve({
          ok: true,
          json: async () => emptyStoriesDocument,
        });
      }
      return Promise.resolve({ ok: false, status: 404 });
    }),
  );

  return {
    resolveStories: () => {
      resolveStories?.({
        ok: true,
        json: async () => emptyStoriesDocument,
      });
    },
    getStoriesCallCount: () => storiesCalls,
  };
}

describe("StoriesShellPage list states", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("shows loading spinner and copy while stories are loading", async () => {
    installFetchMock({ stories: "pending" });

    render(
      <MemoryRouter>
        <AuthProvider>
          <StoriesShellPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    await screen.findByText("Alex");
    expect(screen.getByText(/loading your stories/i)).toBeInTheDocument();
    expect(document.querySelector(".auth-spinner")).toBeTruthy();
    expect(screen.getByRole("main")).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("button", { name: /^new story$/i })).toBeDisabled();
  });

  it("shows empty state copy when the collection is empty", async () => {
    installFetchMock({ stories: "ok" });

    render(
      <MemoryRouter>
        <AuthProvider>
          <StoriesShellPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    await screen.findByText(/you don’t have any stories yet/i);
    expect(screen.queryByText(/loading your stories/i)).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^new story$/i })[0]).toBeEnabled();
  });

  it("shows list error with Try again while identity and sign out stay visible", async () => {
    installFetchMock({ stories: "fail" });

    render(
      <MemoryRouter>
        <AuthProvider>
          <StoriesShellPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    await screen.findByRole("alert");
    expect(
      screen.getByText(
        /we couldn’t load your stories right now\. your session is still active — try again\./i,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Alex")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^sign out$/i })).toBeEnabled();
    expect(screen.getByRole("button", { name: /^try again$/i })).toBeEnabled();
  });

  it("retries the stories fetch when Try again is clicked", async () => {
    const mock = installFetchMock({ stories: "fail", storiesRejectCount: 1 });

    render(
      <MemoryRouter>
        <AuthProvider>
          <StoriesShellPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    await screen.findByRole("alert");
    const user = setupUser();
    await user.click(screen.getByRole("button", { name: /^try again$/i }));

    await waitFor(() => {
      expect(mock.getStoriesCallCount()).toBe(2);
    });
    await screen.findByText(/you don’t have any stories yet/i);
  });

  it("exposes full email on identity title for narrow header tooltips", async () => {
    installFetchMock({ stories: "ok" });

    render(
      <MemoryRouter>
        <AuthProvider>
          <StoriesShellPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    const identity = await screen.findByText("Alex");
    expect(identity).toHaveAttribute("title", "alex@example.com");
    expect(identity.className).toMatch(/truncate/);
  });
});