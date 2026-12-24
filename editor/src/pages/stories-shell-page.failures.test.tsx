import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthProvider } from "@/auth/auth-context";
import { CREATE_STORY_FAILURE_COPY } from "@/lib/story-failure-copy";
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
  actions: [],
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

function installFetchMock(postMode: "fail" | "ok") {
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
        if (postMode === "fail") {
          return Promise.resolve({ ok: false, status: 500 });
        }
        return Promise.resolve({ ok: true, status: 201, json: async () => ({}) });
      }
      if (url === "/api/stories" && (!init || init.method === undefined)) {
        return Promise.resolve({
          ok: true,
          json: async () => emptyStoriesDocument,
        });
      }
      return Promise.resolve({ ok: false, status: 404 });
    }),
  );
}

describe("StoriesShellPage failure UX", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("shows S-03 grouped create failure with Try again", async () => {
    installFetchMock("fail");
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

    await screen.findByRole("alert");
    expect(screen.getByText(CREATE_STORY_FAILURE_COPY)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^try again$/i })).toBeEnabled();
    expect(screen.getByText("Alex")).toBeInTheDocument();
  });

  it("shows S-05c open failure copy from navigation state", async () => {
    installFetchMock("ok");

    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: "/stories",
            state: { openStoryError: true },
          },
        ]}
      >
        <AuthProvider>
          <StoriesShellPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    await screen.findByRole("alert");
    expect(
      screen.getByText(
        /that story isn’t available — it may have been removed or you don’t have access/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /back to your stories/i }),
    ).toBeInTheDocument();
  });
});