import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthProvider } from "@/auth/auth-context";
import * as authContext from "@/auth/auth-context";
import { StoriesShellPage } from "@/pages/stories-shell-page";
import { StoryWorkspacePage } from "@/pages/story-workspace-page";
import { StoryWorkspaceLayout } from "@/pages/story-workspace-layout";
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

const minimalDocument = {
  formatVersion: 1,
  id: "story-open-1",
  title: "Untitled story",
  version: "1.0.0",
  entry: {
    actId: "story-open-1_act_1",
    sceneId: "story-open-1_scene_1",
    beatId: "story-open-1_beat_1",
  },
  acts: [{ id: "story-open-1_act_1", title: "Act 1", order: 1 }],
  scenes: [
    {
      id: "story-open-1_scene_1",
      title: "Scene entry",
      entryBeatId: "story-open-1_beat_1",
    },
  ],
  beats: [
    {
      id: "story-open-1_beat_1",
      sceneId: "story-open-1_scene_1",
      kind: "narration",
      title: "Entry beat",
      body: { text: "" },
    },
  ],
  edges: {
    actScene: [
      {
        fromActId: "story-open-1_act_1",
        toSceneId: "story-open-1_scene_1",
      },
    ],
    sceneBeat: [],
    beat: [],
  },
  libraries: {
    characters: [],
    attributes: [],
    objects: [],
    plotElements: [],
    locations: [],
    flags: [],
    assets: [],
  },
  randomEncounterAllowances: [],
};

const ownedListDocument = {
  class: ["story-collection"],
  properties: {
    count: 1,
    items: [
      {
        id: "story-open-1",
        title: "Untitled story",
        version: "1.0.0",
        updatedAt: "2026-12-08T20:00:00.000Z",
        links: [{ rel: ["self"], href: "/api/stories/story-open-1" }],
        actions: [
          {
            name: "openStory",
            method: "GET",
            href: "/api/stories/story-open-1",
          },
        ],
      },
    ],
  },
  links: [{ rel: ["self"], href: "/api/stories" }],
  actions: [
    {
      name: "createStory",
      method: "POST",
      href: "/api/stories",
    },
  ],
};

function installSignedInAuth() {
  vi.spyOn(authContext, "useAuth").mockReturnValue({
    status: "signed-in",
    entry: null,
    me: meDocument,
    refreshEntry: vi.fn().mockResolvedValue(undefined),
    setSignedInEntry: vi.fn().mockResolvedValue(undefined),
    signOut: vi.fn().mockResolvedValue(undefined),
    sessionExpiryPending: false,
    acknowledgeSessionExpiry: vi.fn(),
  });
}

describe("StoriesShellPage open", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    installSignedInAuth();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/") {
          return Promise.resolve({ ok: true, json: async () => signedEntry });
        }
        if (url === "/api/me") {
          return Promise.resolve({ ok: true, json: async () => meDocument });
        }
        if (url === "/api/stories") {
          return Promise.resolve({
            ok: true,
            json: async () => ownedListDocument,
          });
        }
        if (url === "/api/stories/story-open-1") {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              class: ["story"],
              properties: {
                id: "story-open-1",
                title: "Untitled story",
                version: "1.0.0",
                updatedAt: "2026-12-08T20:00:00.000Z",
                document: minimalDocument,
              },
              links: [
                { rel: ["self"], href: "/api/stories/story-open-1" },
              ],
              actions: [
                {
                  name: "openStory",
                  method: "GET",
                  href: "/api/stories/story-open-1",
                },
                {
                  name: "updateStory",
                  method: "PUT",
                  href: "/api/stories/story-open-1",
                },
              ],
            }),
          });
        }
        return Promise.resolve({ ok: false, status: 404 });
      }),
    );
  });

  it("navigates to the workspace when Open is clicked", async () => {
    const user = setupUser();
    render(
      <MemoryRouter initialEntries={["/stories"]}>
        <AuthProvider>
          <Routes>
            <Route path="/stories" element={<StoriesShellPage />} />
            <Route path="/stories/:storyId" element={<StoryWorkspaceLayout />}>
              <Route index element={<StoryWorkspacePage />} />
            </Route>
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    );

    await screen.findByText("Untitled story");
    await user.click(screen.getByRole("button", { name: /^open$/i }));

    await waitFor(() => {
      expect(screen.getByRole("navigation", { name: /story location/i })).toBeInTheDocument();
    });
    expect(screen.getByText(/all changes saved/i)).toBeInTheDocument();
  });
});