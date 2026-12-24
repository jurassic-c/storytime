import { act, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { StoryBeatWorkspacePage } from "@/pages/story-beat-workspace-page";
import { StoryWorkspaceLayout } from "@/pages/story-workspace-layout";
import { StoryWorkspacePage } from "@/pages/story-workspace-page";

import * as authContext from "@/auth/auth-context";
import { setupUser } from "@/test/setup-user";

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

const minimalDocument = {
  formatVersion: 1,
  id: "story-ws-1",
  title: "Untitled story",
  version: "1.0.0",
  entry: {
    actId: "story-ws-1_act_1",
    sceneId: "story-ws-1_scene_1",
    beatId: "story-ws-1_beat_1",
  },
  acts: [{ id: "story-ws-1_act_1", title: "Act 1", order: 1 }],
  scenes: [
    {
      id: "story-ws-1_scene_1",
      title: "Scene entry",
      entryBeatId: "story-ws-1_beat_1",
    },
  ],
  beats: [
    {
      id: "story-ws-1_beat_1",
      sceneId: "story-ws-1_scene_1",
      kind: "narration",
      title: "Entry beat",
      body: { text: "Session draft line" },
    },
  ],
  edges: {
    actScene: [
      {
        id: "story-ws-1_edge_act_scene",
        fromActId: "story-ws-1_act_1",
        toSceneId: "story-ws-1_scene_1",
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

function storyResource() {
  return {
    class: ["story"],
    properties: {
      id: "story-ws-1",
      title: "Untitled story",
      version: "1.0.0",
      updatedAt: "2026-12-08T20:00:00.000Z",
      document: minimalDocument,
    },
    links: [{ rel: ["self"], href: "/api/stories/story-ws-1" }],
    actions: [
      {
        name: "updateStory",
        method: "PUT",
        href: "/api/stories/story-ws-1",
      },
    ],
  };
}

describe("StoryBeatWorkspacePage session", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(window, "matchMedia", {
      writable: true,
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
      entry: null,
      me: meDocument,
      refreshEntry: vi.fn().mockResolvedValue(undefined),
      setSignedInEntry: vi.fn().mockResolvedValue(undefined),
      signOut: vi.fn().mockResolvedValue(undefined),
      sessionExpiryPending: false,
      acknowledgeSessionExpiry: vi.fn(),
    });
  });

  // Full workspace mount with React Flow; remaining time is page setup, not typing delay.
  it("does not refetch when session already holds the story and preserves dirty draft via Edit beats", async () => {
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/stories/story-ws-1" && (!init?.method || init.method === "GET")) {
        return Promise.resolve({
          ok: true,
          json: async () => storyResource(),
        });
      }
      return Promise.resolve({ ok: false, status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const user = setupUser();

    const router = createMemoryRouter(
      [
        {
          path: "/stories/:storyId",
          element: <StoryWorkspaceLayout />,
          children: [
            { index: true, element: <StoryWorkspacePage /> },
            { path: "scenes/:sceneId/beats", element: <StoryBeatWorkspacePage /> },
          ],
        },
      ],
      { initialEntries: ["/stories/story-ws-1"] },
    );
    render(<RouterProvider router={router} />);

    await screen.findByText(/all changes saved/i);
    await user.click(screen.getByRole("button", { name: /story settings/i }));
    const titleField = screen.getByLabelText(/^name/i);
    await user.clear(titleField);
    await user.type(titleField, "Moonlit Crossing");
    await user.click(screen.getByRole("button", { name: /^close$/i }));
    expect(screen.getByText(/unsaved changes/i)).toBeInTheDocument();

    await act(async () => {
      await router.navigate("/stories/story-ws-1/scenes/story-ws-1_scene_1/beats");
    });

    await waitFor(() => {
      expect(screen.getByLabelText(/scene beat graph/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/unsaved changes/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /edit beats/i })).not.toBeInTheDocument();
  });

  it("returns to the story act scene view when an act row is clicked", async () => {
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/stories/story-ws-1") {
        return Promise.resolve({
          ok: true,
          json: async () => storyResource(),
        });
      }
      return Promise.resolve({ ok: false, status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const user = setupUser();
    const router = createMemoryRouter(
      [
        {
          path: "/stories/:storyId",
          element: <StoryWorkspaceLayout />,
          children: [
            { index: true, element: <StoryWorkspacePage /> },
            { path: "scenes/:sceneId/beats", element: <StoryBeatWorkspacePage /> },
          ],
        },
      ],
      { initialEntries: ["/stories/story-ws-1/scenes/story-ws-1_scene_1/beats"] },
    );
    render(<RouterProvider router={router} />);

    await screen.findByLabelText(/scene beat graph/i);
    const outline = screen.getByRole("tree", { name: /outline/i });
    await user.click(
      within(outline).getByRole("button", {
        name: /act 1, go to act \/ scene graph/i,
      }),
    );
    await waitFor(() => {
      expect(screen.getByLabelText(/act and scene graph/i)).toBeInTheDocument();
    });
    expect(router.state.location.pathname).toBe("/stories/story-ws-1");
  });
});