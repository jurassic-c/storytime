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
  id: "story-xf-1",
  title: "Untitled story",
  version: "1.0.0",
  entry: {
    actId: "story-xf-1_act_1",
    sceneId: "story-xf-1_scene_1",
    beatId: "story-xf-1_beat_1",
  },
  acts: [{ id: "story-xf-1_act_1", title: "Act 1", order: 1 }],
  scenes: [
    {
      id: "story-xf-1_scene_1",
      title: "Scene 1",
      entryBeatId: "story-xf-1_beat_1",
    },
    {
      id: "story-xf-1_scene_2",
      title: "Scene 2",
      entryBeatId: "story-xf-1_beat_2",
    },
  ],
  beats: [
    {
      id: "story-xf-1_beat_1",
      sceneId: "story-xf-1_scene_1",
      kind: "narration",
      title: "Bridge watch",
      body: { text: "Hello" },
    },
    {
      id: "story-xf-1_beat_2",
      sceneId: "story-xf-1_scene_2",
      kind: "narration",
      title: "Harbor entry",
      body: { text: "" },
    },
  ],
  edges: {
    actScene: [
      {
        id: "story-xf-1_edge_act_scene",
        fromActId: "story-xf-1_act_1",
        toSceneId: "story-xf-1_scene_1",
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

const emptyEntryWarning = {
  code: "EMPTY_ENTRY_BEAT_NARRATION",
  message: "Scene 2 entry beat has no narration text.",
  beatId: "story-xf-1_beat_2",
};

function storyResource() {
  return {
    class: ["story"],
    properties: {
      id: "story-xf-1",
      title: "Untitled story",
      version: "1.0.0",
      document: twoSceneDocument,
    },
    links: [
      {
        rel: ["validation"],
        href: "/api/stories/story-xf-1/validation",
      },
    ],
    actions: [
      {
        name: "updateStory",
        method: "PUT",
        href: "/api/stories/story-xf-1",
      },
    ],
  };
}

describe("StoryBeatWorkspacePage validation focus", () => {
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
        if (url.includes("/validation")) {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              class: ["story-validation"],
              properties: {
                storyId: "story-xf-1",
                errors: [],
                warnings: [emptyEntryWarning],
              },
              links: [],
              actions: [],
            }),
          });
        }
        if (url.includes("/api/stories/story-xf-1")) {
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

  it("navigates to another scene and selects the warning target beat", async () => {
    const user = setupUser();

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
        initialEntries: ["/stories/story-xf-1/scenes/story-xf-1_scene_1/beats"],
      },
    );

    render(<RouterProvider router={router} />);

    await screen.findByLabelText(/scene beat graph/i);
    await screen.findByRole("region", { name: /validation/i });

    await user.click(
      screen.getByRole("button", {
        name: /warning — scene 2 entry beat has no narration text/i,
      }),
    );

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        "/stories/story-xf-1/scenes/story-xf-1_scene_2/beats",
      );
    });

    const summary = await screen.findByRole("complementary", {
      name: /highlighted beat/i,
    });
    expect(
      within(summary).getByRole("heading", { level: 3, name: /harbor entry/i }),
    ).toBeInTheDocument();
    expect(within(summary).queryByLabelText(/narration text/i)).not.toBeInTheDocument();

    await user.click(
      within(screen.getByTestId("beat-canvas-toolbar")).getByRole("button", {
        name: /^open beat$/i,
      }),
    );
    await screen.findByLabelText("Narration text", { exact: true });
    expect(
      screen.getByRole("region", { name: /beat editor/i }),
    ).toBeInTheDocument();
  });
});

const twoSceneWithSetOnScene1 = {
  ...twoSceneDocument,
  scenes: [
    {
      id: "story-xf-1_scene_1",
      title: "Scene 1",
      entryBeatId: "story-xf-1_beat_1",
      attachedSetIds: ["harbor_pier"],
      activeSetId: "harbor_pier",
    },
    {
      id: "story-xf-1_scene_2",
      title: "Scene 2",
      entryBeatId: "story-xf-1_beat_2",
      attachedSetIds: [],
    },
  ],
  libraries: {
    characters: [],
    attributes: [],
    objects: [],
    plotElements: [],
    locations: [],
    sets: [{ id: "harbor_pier", name: "Harbor pier", identity: { idOverride: false } }],
    flags: [],
    assets: [],
  },
};

const scene2SetError = {
  code: "SCENE_NO_ATTACHED_SETS",
  message: "Scene 2 — add at least one attached set",
  sceneId: "story-xf-1_scene_2",
};

function stackLayoutMatchMedia() {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("max-width"),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
  Object.defineProperty(window, "innerWidth", {
    writable: true,
    configurable: true,
    value: 375,
  });
}

describe("StoryBeatWorkspacePage set validation focus", () => {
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
        if (url.includes("/validation")) {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              class: ["story-validation"],
              properties: {
                storyId: "story-xf-1",
                errors: [scene2SetError],
                warnings: [],
              },
              links: [],
              actions: [],
            }),
          });
        }
        if (url.includes("/api/stories/story-xf-1")) {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              ...storyResource(),
              properties: {
                ...storyResource().properties,
                document: twoSceneWithSetOnScene1,
              },
            }),
          });
        }
        return Promise.resolve({ ok: false, status: 404 });
      }),
    );
  });

  it("navigates to failing scene and expands Sets accordion in stacked layout", async () => {
    stackLayoutMatchMedia();
    const user = setupUser();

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
          ],
        },
      ],
      {
        initialEntries: ["/stories/story-xf-1/scenes/story-xf-1_scene_1/beats"],
      },
    );

    render(<RouterProvider router={router} />);

    await screen.findByRole("region", { name: /validation/i });
    await user.click(
      screen.getByRole("button", {
        name: /error — scene 2 — add at least one attached set/i,
      }),
    );

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        "/stories/story-xf-1/scenes/story-xf-1_scene_2/beats",
      );
    });

    const setsSummary = screen.getAllByText("Sets").find((node) => node.closest("summary"));
    expect(setsSummary?.closest("details")).toHaveAttribute("open");
    expect(
      screen.getByRole("button", { name: /^create set$/i }),
    ).toBeInTheDocument();
  });

  it("expands Sets accordion for same-scene set errors without changing highlighted beat", async () => {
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

    const scene2OnlyErrorOnScene2 = {
      ...twoSceneWithSetOnScene1,
      scenes: [
        twoSceneWithSetOnScene1.scenes[0],
        {
          ...twoSceneWithSetOnScene1.scenes[1],
          attachedSetIds: [],
        },
      ],
    };

    const sameSceneSetError = {
      code: "SCENE_NO_ACTIVE_SET",
      message: "Scene 2 — choose an active set among attachments",
      sceneId: "story-xf-1_scene_2",
    };

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/validation")) {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              class: ["story-validation"],
              properties: {
                storyId: "story-xf-1",
                errors: [sameSceneSetError],
                warnings: [],
              },
              links: [],
              actions: [],
            }),
          });
        }
        if (url.includes("/api/stories/story-xf-1")) {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              ...storyResource(),
              properties: {
                ...storyResource().properties,
                document: {
                  ...scene2OnlyErrorOnScene2,
                  scenes: [
                    scene2OnlyErrorOnScene2.scenes[0],
                    {
                      ...scene2OnlyErrorOnScene2.scenes[1],
                      attachedSetIds: ["harbor_pier"],
                      activeSetId: undefined,
                    },
                  ],
                },
              },
            }),
          });
        }
        return Promise.resolve({ ok: false, status: 404 });
      }),
    );

    const user = setupUser();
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
          ],
        },
      ],
      {
        initialEntries: ["/stories/story-xf-1/scenes/story-xf-1_scene_2/beats"],
      },
    );

    render(<RouterProvider router={router} />);

    await screen.findByRole("region", { name: /validation/i });
    const harborHeading = await screen.findByRole("heading", {
      level: 3,
      name: /harbor entry/i,
    });
    await user.click(
      screen.getByRole("button", {
        name: /error — scene 2 — choose an active set among attachments/i,
      }),
    );
    expect(
      within(screen.getByRole("complementary", { name: /beat graph/i })).getByRole(
        "button",
        { name: /^create set$/i },
      ),
    ).toBeInTheDocument();
    expect(harborHeading).toBeInTheDocument();
  });
});

const twoSceneCharacterOrphanOnScene2 = {
  ...twoSceneDocument,
  scenes: [
    {
      id: "story-xf-1_scene_1",
      title: "Scene 1",
      entryBeatId: "story-xf-1_beat_1",
      attachedCharacterIds: [],
    },
    {
      id: "story-xf-1_scene_2",
      title: "Scene 2",
      entryBeatId: "story-xf-1_beat_2",
      attachedCharacterIds: ["missing_hero"],
    },
  ],
};

const scene2CharacterOrphanError = {
  code: "SCENE_UNKNOWN_CHARACTER_ID",
  message: "Scene 2 — attached character missing_hero is missing from the story library",
  sceneId: "story-xf-1_scene_2",
};

describe("StoryBeatWorkspacePage character validation focus", () => {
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
        if (url.includes("/validation")) {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              class: ["story-validation"],
              properties: {
                storyId: "story-xf-1",
                errors: [scene2CharacterOrphanError],
                warnings: [],
              },
              links: [],
              actions: [],
            }),
          });
        }
        if (url.includes("/api/stories/story-xf-1")) {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              ...storyResource(),
              properties: {
                ...storyResource().properties,
                document: twoSceneCharacterOrphanOnScene2,
              },
            }),
          });
        }
        return Promise.resolve({ ok: false, status: 404 });
      }),
    );
  });

  it("navigates to failing scene and expands Characters accordion in stacked layout", async () => {
    stackLayoutMatchMedia();
    const user = setupUser();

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
          ],
        },
      ],
      {
        initialEntries: ["/stories/story-xf-1/scenes/story-xf-1_scene_1/beats"],
      },
    );

    render(<RouterProvider router={router} />);

    await screen.findByRole("region", { name: /validation/i });
    await user.click(
      screen.getByRole("button", {
        name: /error — scene 2 — attached character missing_hero is missing from the story library/i,
      }),
    );

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        "/stories/story-xf-1/scenes/story-xf-1_scene_2/beats",
      );
    });

    const charactersSummary = screen
      .getAllByText(/^Characters/)
      .find((node) => node.closest("summary"));
    expect(charactersSummary?.closest("details")).toHaveAttribute("open");
    expect(
      screen.getByRole("button", { name: /^create character$/i }),
    ).toBeInTheDocument();
  });
});