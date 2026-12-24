import { render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as authContext from "@/auth/auth-context";
import { StoryBeatWorkspacePage } from "@/pages/story-beat-workspace-page";
import { StoryCharacterEditorPage } from "@/pages/story-character-editor-page";
import { StoryWorkspaceLayout } from "@/pages/story-workspace-layout";
import { createCharacterAndAttach } from "@/features/story-workspace/story-graph-mutations";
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

function documentWithCharacter() {
  return createCharacterAndAttach(
    workspaceDocument as Parameters<typeof createCharacterAndAttach>[0],
    "story-ed-1_scene_1",
    { name: "Alice", id: "alice" },
  );
}

function storyResource(document = documentWithCharacter()) {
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

function setupFetch(document = documentWithCharacter()) {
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

function workspaceRouter(initialEntry: string | { pathname: string; state?: unknown }) {
  return createMemoryRouter(
    [
      {
        path: "/stories/:storyId",
        element: <StoryWorkspaceLayout />,
        children: [
          { path: "scenes/:sceneId/beats", element: <StoryBeatWorkspacePage /> },
          {
            path: "scenes/:sceneId/characters/:characterId",
            element: <StoryCharacterEditorPage />,
          },
        ],
      },
    ],
    { initialEntries: [initialEntry] },
  );
}

describe("StoryCharacterEditorPage", () => {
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

  it("renders character identity and back link to scene graph by default", async () => {
    render(
      <RouterProvider
        router={workspaceRouter(
          "/stories/story-ed-1/scenes/story-ed-1_scene_1/characters/alice",
        )}
      />,
    );

    await screen.findByRole("region", { name: /character editor/i });
    expect(screen.getByRole("heading", { level: 2, name: /alice/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /back to scene graph/i })).toHaveAttribute(
      "href",
      "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats",
    );
    expect(screen.getByLabelText(/^id/i)).not.toHaveAttribute("readonly");
    expect(screen.getByText(/character fields for all characters/i)).toBeInTheDocument();
  });

  it("shows Back to beat when opened with beat returnTo state", async () => {
    render(
      <RouterProvider
        router={workspaceRouter({
          pathname: "/stories/story-ed-1/scenes/story-ed-1_scene_1/characters/alice",
          state: { returnTo: { kind: "beat", beatId: "story-ed-1_beat_2" } },
        })}
      />,
    );

    await screen.findByRole("region", { name: /character editor/i });
    expect(screen.getByRole("link", { name: /back to beat/i })).toHaveAttribute(
      "href",
      "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats/story-ed-1_beat_2",
    );
  });

  it("shows alert when character id is missing from the story", async () => {
    render(
      <RouterProvider
        router={workspaceRouter(
          "/stories/story-ed-1/scenes/story-ed-1_scene_1/characters/unknown",
        )}
      />,
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/this character is not in the story/i);
  });

  it("exits character editor when a beat is selected in the outline", async () => {
    const user = setupUser();
    const router = workspaceRouter(
      "/stories/story-ed-1/scenes/story-ed-1_scene_1/characters/alice",
    );
    render(<RouterProvider router={router} />);

    await screen.findByRole("region", { name: /character editor/i });
    const outline = screen.getByRole("tree", { name: /outline/i });
    await user.click(within(outline).getByRole("button", { name: /^fork$/i }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats",
      );
    });
    expect(screen.queryByRole("region", { name: /character editor/i })).not.toBeInTheDocument();
  });

  it("focuses Name input when opened with focusCharacterName router state", async () => {
    const router = createMemoryRouter(
      [
        {
          path: "/stories/:storyId",
          element: <StoryWorkspaceLayout />,
          children: [
            {
              path: "scenes/:sceneId/characters/:characterId",
              element: <StoryCharacterEditorPage />,
            },
          ],
        },
      ],
      {
        initialEntries: [
          {
            pathname:
              "/stories/story-ed-1/scenes/story-ed-1_scene_1/characters/alice",
            state: { focusCharacterName: true },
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