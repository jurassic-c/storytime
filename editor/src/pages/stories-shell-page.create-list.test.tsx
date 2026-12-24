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

type StoriesGetMode = "pending" | "empty" | "owned-list";

function installFetchMock(sequence: { storiesGets: StoriesGetMode[] }) {
  let storiesGetIndex = 0;
  let resolvePending: ((value: unknown) => void) | null = null;
  const pendingPromise = new Promise((resolve) => {
    resolvePending = resolve;
  });

  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/" && (!init || init.method === undefined)) {
        return Promise.resolve({ ok: true, json: async () => signedEntry });
      }
      if (url === "/api/me") {
        return Promise.resolve({ ok: true, json: async () => meDocument });
      }
      if (url === "/api/stories" && init?.method === "POST") {
        return Promise.resolve({
          ok: true,
          status: 201,
          json: async () => ({
            class: ["story"],
            properties: {
              id: "story-new",
              title: "Untitled story",
              version: "1.0.0",
              updatedAt: "2026-12-08T20:00:00.000Z",
              document: { entry: { beatId: "beat-1" } },
            },
            links: [],
            actions: [],
          }),
        });
      }
      if (url === "/api/stories" && (!init || init.method === undefined)) {
        const mode = sequence.storiesGets[storiesGetIndex];
        storiesGetIndex += 1;
        if (mode === "pending") {
          return pendingPromise;
        }
        if (mode === "empty") {
          return Promise.resolve({
            ok: true,
            json: async () => emptyStoriesDocument,
          });
        }
        if (mode === "owned-list") {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              class: ["story-collection"],
              properties: {
                count: 1,
                items: [
                  {
                    id: "story-new",
                    title: "Untitled story",
                    version: "1.0.0",
                    updatedAt: "2026-12-08T20:00:00.000Z",
                    links: [{ rel: ["self"], href: "/api/stories/story-new" }],
                  },
                ],
              },
              links: [{ rel: ["self"], href: "/api/stories" }],
              actions: [createStoryAction],
            }),
          });
        }
        return Promise.resolve({ ok: false, status: 500 });
      }
      return Promise.resolve({ ok: false, status: 404 });
    }),
  );

  return {
    resolvePending: () => {
      resolvePending?.({
        ok: true,
        json: async () => emptyStoriesDocument,
      });
    },
  };
}

describe("StoriesShellPage create and list affordances", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("enables New story from createStory when the collection is empty", async () => {
    installFetchMock({ storiesGets: ["empty"] });

    render(
      <MemoryRouter>
        <AuthProvider>
          <StoriesShellPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    await screen.findByText(/you don’t have any stories yet/i);
    const buttons = screen.getAllByRole("button", { name: /^new story$/i });
    for (const button of buttons) {
      expect(button).toBeEnabled();
    }
  });

  it("disables New story only while collection affordances are loading", async () => {
    const mock = installFetchMock({ storiesGets: ["pending"] });

    render(
      <MemoryRouter>
        <AuthProvider>
          <StoriesShellPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    await screen.findByText("Alex");
    expect(screen.getByRole("button", { name: /^new story$/i })).toBeDisabled();
    mock.resolvePending();
    await screen.findByText(/you don’t have any stories yet/i);
    expect(screen.getAllByRole("button", { name: /^new story$/i })[0]).toBeEnabled();
  });

  it("creates a story and shows the owned list row", async () => {
    installFetchMock({ storiesGets: ["empty", "owned-list"] });
    const user = setupUser();

    render(
      <MemoryRouter>
        <AuthProvider>
          <StoriesShellPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    await screen.findByText(/you don’t have any stories yet/i);
    await user.click(screen.getAllByRole("button", { name: /^new story$/i })[0]!);

    await waitFor(() => {
      expect(screen.getByText("Untitled story")).toBeInTheDocument();
    });
    expect(screen.getByText(/owned by you/i)).toBeInTheDocument();
  });
});