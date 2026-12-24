import { render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as authContext from "@/auth/auth-context";
import { StoryBeatWorkspacePage } from "@/pages/story-beat-workspace-page";
import { StorySetEditorPage } from "@/pages/story-set-editor-page";
import { StoryWorkspaceLayout } from "@/pages/story-workspace-layout";
import { createSetAndAttach } from "@/features/story-workspace/story-graph-mutations";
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

const workspaceDocument = {
  formatVersion: 1,
  id: "story-ed-1",
  title: "Untitled story",
  version: "1.0.0",
  entry: {
    actId: "story-ed-1_act_1",
    sceneId: "story-ed-1_scene_1",
    beatId: "story-ed-1_beat_1",
  },
  acts: [{ id: "story-ed-1_act_1", title: "Act 1", order: 1 }],
  scenes: [
    {
      id: "story-ed-1_scene_1",
      title: "Scene entry",
      entryBeatId: "story-ed-1_beat_1",
      attachedSetIds: [],
    },
    {
      id: "story-ed-1_scene_2",
      title: "Scene two",
      entryBeatId: "story-ed-1_beat_3",
      attachedSetIds: [],
    },
  ],
  beats: [
    {
      id: "story-ed-1_beat_1",
      sceneId: "story-ed-1_scene_1",
      kind: "narration",
      title: "Entry beat",
      body: { text: "" },
    },
    {
      id: "story-ed-1_beat_2",
      sceneId: "story-ed-1_scene_1",
      kind: "choice",
      title: "Fork",
      body: { prompt: "" },
    },
    {
      id: "story-ed-1_beat_3",
      sceneId: "story-ed-1_scene_2",
      kind: "narration",
      title: "Harbor beat",
      body: { text: "" },
    },
  ],
  edges: {
    actScene: [
      {
        id: "story-ed-1_edge_act_scene",
        fromActId: "story-ed-1_act_1",
        toSceneId: "story-ed-1_scene_1",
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
    sets: [],
    flags: [],
    assets: [],
  },
  randomEncounterAllowances: [],
};

function documentWithSet() {
  return createSetAndAttach(
    workspaceDocument as Parameters<typeof createSetAndAttach>[0],
    "story-ed-1_scene_1",
    { name: "Harbor pier", id: "harbor_pier" },
  );
}

function storyResource(document = documentWithSet()) {
  return {
    class: ["story"],
    properties: {
      id: "story-ed-1",
      title: "Untitled story",
      version: "1.0.0",
      document,
    },
    links: [{ rel: ["validation"], href: "/api/stories/story-ed-1/validation" }],
    actions: [
      {
        name: "updateStory",
        method: "PUT",
        href: "/api/stories/story-ed-1",
      },
    ],
  };
}

function setupFetch(document = documentWithSet()) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/validation")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            class: ["story-validation"],
            properties: { storyId: "story-ed-1", errors: [], warnings: [] },
            links: [],
            actions: [],
          }),
        });
      }
      if (url.includes("/api/stories/story-ed-1")) {
        return Promise.resolve({
          ok: true,
          json: async () => storyResource(document),
        });
      }
      return Promise.resolve({ ok: false, status: 404 });
    }),
  );
}

function workspaceRouter(initialEntry: string) {
  return createMemoryRouter(
    [
      {
        path: "/stories/:storyId",
        element: <StoryWorkspaceLayout />,
        children: [
          { path: "scenes/:sceneId/beats", element: <StoryBeatWorkspacePage /> },
          { path: "scenes/:sceneId/sets/:setId", element: <StorySetEditorPage /> },
        ],
      },
    ],
    { initialEntries: [initialEntry] },
  );
}

describe("StorySetEditorPage", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    setupFetch();
    vi.spyOn(authContext, "useAuth").mockReturnValue({
      status: "signed-in",
      me: meDocument,
      sessionExpiryPending: false,
      signOut: vi.fn(),
    } as authContext.AuthContextValue);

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
  });

  it("renders set identity fields and back link to scene beat graph", async () => {
    render(
      <RouterProvider
        router={workspaceRouter(
          "/stories/story-ed-1/scenes/story-ed-1_scene_1/sets/harbor_pier",
        )}
      />,
    );

    await screen.findByRole("region", { name: /set editor/i });
    expect(screen.getByRole("heading", { level: 2, name: /harbor pier/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/^name/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /back to scene graph/i })).toHaveAttribute(
      "href",
      "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats",
    );
  });

  it("shows alert and back link when set id is missing from the story", async () => {
    render(
      <RouterProvider
        router={workspaceRouter(
          "/stories/story-ed-1/scenes/story-ed-1_scene_1/sets/unknown-set",
        )}
      />,
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/not in the story/i);
    expect(screen.getByRole("link", { name: /back to scene graph/i })).toHaveAttribute(
      "href",
      "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats",
    );
  });

  it("exits set editor when a beat is selected in the outline without opening beat editor", async () => {
    const user = setupUser();
    const router = workspaceRouter(
      "/stories/story-ed-1/scenes/story-ed-1_scene_1/sets/harbor_pier",
    );
    render(<RouterProvider router={router} />);

    await screen.findByRole("region", { name: /set editor/i });
    const outline = screen.getByRole("tree", { name: /outline/i });
    await user.click(within(outline).getByRole("button", { name: /^fork$/i }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats",
      );
    });
    expect(screen.queryByRole("region", { name: /set editor/i })).not.toBeInTheDocument();
  });

  it("navigates to scene beat graph when outline scene is selected", async () => {
    const user = setupUser();
    const router = workspaceRouter(
      "/stories/story-ed-1/scenes/story-ed-1_scene_1/sets/harbor_pier",
    );
    render(<RouterProvider router={router} />);

    await screen.findByRole("region", { name: /set editor/i });
    const outline = screen.getByRole("tree", { name: /outline/i });
    await user.click(
      within(outline).getByRole("button", { name: /scene two/i }),
    );

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        "/stories/story-ed-1/scenes/story-ed-1_scene_2/beats",
      );
    });
  });

  it("focuses Name input when opened with focusSetName router state", async () => {
    const router = createMemoryRouter(
      [
        {
          path: "/stories/:storyId",
          element: <StoryWorkspaceLayout />,
          children: [
            { path: "scenes/:sceneId/sets/:setId", element: <StorySetEditorPage /> },
          ],
        },
      ],
      {
        initialEntries: [
          {
            pathname:
              "/stories/story-ed-1/scenes/story-ed-1_scene_1/sets/harbor_pier",
            state: { focusSetName: true },
          },
        ],
      },
    );
    render(<RouterProvider router={router} />);

    const nameInput = await screen.findByLabelText(/^name/i);
    await waitFor(() => {
      expect(nameInput).toHaveFocus();
    });
  });
});