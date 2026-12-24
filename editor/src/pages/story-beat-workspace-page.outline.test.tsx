import { render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as authContext from "@/auth/auth-context";
import { StoryBeatEditorPage } from "@/pages/story-beat-editor-page";
import { StoryBeatWorkspacePage } from "@/pages/story-beat-workspace-page";
import { StoryWorkspaceLayout } from "@/pages/story-workspace-layout";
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

const twoSceneDocument = {
  formatVersion: 1,
  id: "story-ol-1",
  title: "Outline story",
  version: "1.0.0",
  entry: {
    actId: "story-ol-1_act_1",
    sceneId: "story-ol-1_scene_1",
    beatId: "story-ol-1_beat_1",
  },
  acts: [{ id: "story-ol-1_act_1", title: "Act 1", order: 1 }],
  scenes: [
    {
      id: "story-ol-1_scene_1",
      title: "Scene 1",
      entryBeatId: "story-ol-1_beat_1",
    },
    {
      id: "story-ol-1_scene_2",
      title: "Scene 2",
      entryBeatId: "story-ol-1_beat_2",
    },
  ],
  beats: [
    {
      id: "story-ol-1_beat_1",
      sceneId: "story-ol-1_scene_1",
      kind: "narration",
      title: "Opening",
      body: { text: "Hello" },
    },
    {
      id: "story-ol-1_beat_2",
      sceneId: "story-ol-1_scene_2",
      kind: "narration",
      title: "Harbor entry",
      body: { text: "" },
    },
    {
      id: "story-ol-1_beat_3",
      sceneId: "story-ol-1_scene_1",
      kind: "narration",
      title: "After opening",
      body: { text: "More" },
    },
  ],
  edges: {
    actScene: [
      {
        id: "story-ol-1_edge_act_scene",
        fromActId: "story-ol-1_act_1",
        toSceneId: "story-ol-1_scene_1",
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
      id: "story-ol-1",
      title: "Outline story",
      version: "1.0.0",
      document: twoSceneDocument,
    },
    links: [],
    actions: [
      {
        name: "updateStory",
        method: "PUT",
        href: "/api/stories/story-ol-1",
      },
    ],
  };
}

describe("StoryBeatWorkspacePage outline navigation", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(authContext, "useAuth").mockReturnValue({
      status: "signed-in",
      me: meDocument,
      sessionExpiryPending: false,
      signOut: vi.fn(),
    } as authContext.AuthContextValue);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/stories/story-ol-1")) {
          return Promise.resolve({
            ok: true,
            json: async () => storyResource(),
          });
        }
        return Promise.resolve({ ok: false, status: 404 });
      }),
    );

    Object.defineProperty(window, "innerWidth", {
      writable: true,
      configurable: true,
      value: 1280,
    });

    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  function renderBeatPage(initialScene = "story-ol-1_scene_1") {
    const router = createMemoryRouter(
      [
        {
          path: "/stories/:storyId",
          element: <StoryWorkspaceLayout />,
          children: [
            {
              path: "scenes/:sceneId/beats",
              element: <StoryBeatWorkspacePage />,
            },
            {
              path: "scenes/:sceneId/beats/:beatId",
              element: <StoryBeatEditorPage />,
            },
          ],
        },
      ],
      {
        initialEntries: [`/stories/story-ol-1/scenes/${initialScene}/beats`],
      },
    );
    render(<RouterProvider router={router} />);
    return router;
  }

  it("navigates to another scene when a scene row is clicked in the outline", async () => {
    const user = setupUser();
    const router = renderBeatPage();

    const outline = await screen.findByRole("tree", { name: /outline/i });
    await user.click(within(outline).getByRole("button", { name: "Scene 2", exact: true }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        "/stories/story-ol-1/scenes/story-ol-1_scene_2/beats",
      );
    });

    const summary = await screen.findByRole("complementary", {
      name: /highlighted beat/i,
    });
    expect(
      within(summary).getByRole("heading", { level: 3, name: /harbor entry/i }),
    ).toBeInTheDocument();
  });

  it("selects a beat from another scene when its outline row is clicked", async () => {
    const user = setupUser();
    const router = renderBeatPage();

    const outline = await screen.findByRole("tree", { name: /outline/i });
    await user.click(within(outline).getByRole("button", { name: "Harbor entry", exact: true }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        "/stories/story-ol-1/scenes/story-ol-1_scene_2/beats",
      );
    });

    const summary = await screen.findByRole("complementary", {
      name: /highlighted beat/i,
    });
    expect(
      within(summary).getByRole("heading", { level: 3, name: /harbor entry/i }),
    ).toBeInTheDocument();
  });

  it("toolbar Open beat opens the non-entry beat selected in the outline right after load", async () => {
    const user = setupUser();
    const router = renderBeatPage();

    const outline = await screen.findByRole("tree", { name: /outline/i });
    await user.click(
      within(outline).getByRole("button", { name: "After opening", exact: true }),
    );
    const toolbar = await screen.findByTestId("beat-canvas-toolbar");
    await user.click(within(toolbar).getByRole("button", { name: /^open beat$/i }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        "/stories/story-ol-1/scenes/story-ol-1_scene_1/beats/story-ol-1_beat_3",
      );
    });
  });

  it("opens the beat editor from outline Open using the beat row scene id", async () => {
    const user = setupUser();
    const router = renderBeatPage();

    const outline = await screen.findByRole("tree", { name: /outline/i });
    const openingLabel = within(outline).getByRole("button", {
      name: "Opening",
      exact: true,
    });
    const openingRow = openingLabel.closest('[role="treeitem"]');
    expect(openingRow).toBeTruthy();
    await user.click(
      within(openingRow as HTMLElement).getByRole("button", { name: /^open beat$/i }),
    );

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        "/stories/story-ol-1/scenes/story-ol-1_scene_1/beats/story-ol-1_beat_1",
      );
    });
    await screen.findByRole("region", { name: /beat editor/i });
  });

  it("outline Open navigates to the beat scene when it differs from the route scene", async () => {
    const user = setupUser();
    const router = renderBeatPage();

    const outline = await screen.findByRole("tree", { name: /outline/i });
    const harborRow = within(outline).getByRole("treeitem", { name: /harbor entry/i });
    await user.click(
      within(harborRow).getByRole("button", { name: /^open beat$/i }),
    );

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        "/stories/story-ol-1/scenes/story-ol-1_scene_2/beats/story-ol-1_beat_2",
      );
    });
    await screen.findByRole("region", { name: /beat editor/i });
  });

  it("opens the beat editor when an outline beat label is double-clicked with row scene id", async () => {
    const user = setupUser();
    const router = renderBeatPage();

    const outline = await screen.findByRole("tree", { name: /outline/i });
    const harborRow = within(outline).getByRole("treeitem", { name: /harbor entry/i });
    await user.dblClick(
      within(harborRow).getByRole("button", { name: /harbor entry/i }),
    );

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        "/stories/story-ol-1/scenes/story-ol-1_scene_2/beats/story-ol-1_beat_2",
      );
    });
    await screen.findByRole("region", { name: /beat editor/i });
  });

  it("selects an in-scene beat when its outline row is clicked", async () => {
    const user = setupUser();
    renderBeatPage();

    const outline = await screen.findByRole("tree", { name: /outline/i });
    await user.click(
      within(outline).getByRole("button", { name: "After opening", exact: true }),
    );

    const summary = await screen.findByRole("complementary", {
      name: /highlighted beat/i,
    });
    await waitFor(() => {
      expect(
        within(summary).getByRole("heading", { level: 3, name: /after opening/i }),
      ).toBeInTheDocument();
    });
  });
});