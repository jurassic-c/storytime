import { render, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as authContext from "@/auth/auth-context";
import { StoriesShellPage } from "@/pages/stories-shell-page";
import { StoryWorkspacePage } from "@/pages/story-workspace-page";
import { StoryWorkspaceLayout } from "@/pages/story-workspace-layout";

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

describe("StoryWorkspacePage open errors", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
    vi.spyOn(authContext, "useAuth").mockReturnValue({
      status: "signed-in",
      me: meDocument,
      sessionExpiryPending: false,
      signOut: vi.fn(),
    } as authContext.AuthContextValue);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url === "/api/" && (!init || init.method === undefined)) {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              class: ["api"],
              properties: { authenticated: true },
              links: [],
              actions: [],
            }),
          });
        }
        if (url === "/api/me") {
          return Promise.resolve({ ok: true, json: async () => meDocument });
        }
        if (url === "/api/stories/missing-story") {
          return Promise.resolve({ ok: false, status: 404 });
        }
        if (url === "/api/stories") {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              class: ["story-collection"],
              properties: { count: 0, items: [] },
              links: [],
              actions: [],
            }),
          });
        }
        return Promise.resolve({ ok: false, status: 404 });
      }),
    );
  });

  it("redirects to the list when GET story returns 404", async () => {
    const router = createMemoryRouter(
      [
        { path: "/stories", element: <StoriesShellPage /> },
        {
          path: "/stories/:storyId",
          element: <StoryWorkspaceLayout />,
          children: [{ index: true, element: <StoryWorkspacePage /> }],
        },
      ],
      { initialEntries: ["/stories/missing-story"] },
    );

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/stories");
    });
  });
});