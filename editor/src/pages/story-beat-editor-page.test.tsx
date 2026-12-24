import { act, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as authContext from "@/auth/auth-context";
import { StoryBeatEditorPage } from "@/pages/story-beat-editor-page";
import { StoryCharacterEditorPage } from "@/pages/story-character-editor-page";
import { StoryBeatWorkspacePage } from "@/pages/story-beat-workspace-page";
import { StoryWorkspaceLayout } from "@/pages/story-workspace-layout";
import { StoryWorkspacePage } from "@/pages/story-workspace-page";
import { SCENE_BEAT_EMPTY_COPY } from "@/features/story-workspace/containers/scene-beat-summary";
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
    flags: [],
    assets: [],
  },
  randomEncounterAllowances: [],
};

const blockingValidationWarning = {
  code: "DANGLING_CHOICE_PATH",
  message: "Choice option has no Goes to target.",
  beatId: "story-ed-1_beat_2",
};

function storyResource() {
  return {
    class: ["story"],
    properties: {
      id: "story-ed-1",
      title: "Untitled story",
      version: "1.0.0",
      document: workspaceDocument,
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

function setupFetch() {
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
              storyId: "story-ed-1",
              errors: [],
              warnings: [blockingValidationWarning],
            },
            links: [],
            actions: [],
          }),
        });
      }
      if (url.includes("/api/stories/story-ed-1")) {
        return Promise.resolve({
          ok: true,
          json: async () => storyResource(),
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
          { path: "scenes/:sceneId/beats/:beatId", element: <StoryBeatEditorPage /> },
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

describe("StoryBeatEditorPage", () => {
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

  it("renders narration fields with Beat editor mode and validation drawer", async () => {
    render(
      <RouterProvider
        router={workspaceRouter(
          "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats/story-ed-1_beat_1",
        )}
      />,
    );

    await screen.findByRole("region", { name: /beat editor/i });
    expect(screen.getByRole("heading", { level: 2, name: /entry beat/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/narration text/i)).toBeInTheDocument();
    await screen.findByRole("region", { name: /validation/i });
    expect(screen.getByText(/no goes to target/i)).toBeInTheDocument();
  });

  it("renders choice beat fields on the beat route", async () => {
    render(
      <RouterProvider
        router={workspaceRouter(
          "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats/story-ed-1_beat_2",
        )}
      />,
    );

    await screen.findByRole("region", { name: /beat editor/i });
    expect(screen.getByRole("button", { name: /add option/i })).toBeInTheDocument();
  });

  // Full beat-editor mount with React Flow; remaining time is page setup, not typing delay.
  it("keeps dirty edits after back to scene graph", async () => {
    const user = setupUser();
    const router = workspaceRouter(
      "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats/story-ed-1_beat_1",
    );
    render(<RouterProvider router={router} />);

    const narration = await screen.findByLabelText(/narration text/i);
    await user.type(narration, "Draft survives back navigation.");
    expect(narration).toHaveFocus();
    expect(narration).toHaveValue("Draft survives back navigation.");
    expect(screen.getByText(/unsaved changes/i)).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: /back to scene graph/i }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats",
      );
    });
    expect(screen.getByRole("region", { name: /scene workspace/i })).toBeInTheDocument();
    expect(screen.getByText(/unsaved changes/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/narration text/i)).not.toBeInTheDocument();

    await user.click(
      within(screen.getByTestId("beat-canvas-toolbar")).getByRole("button", {
        name: /^open beat$/i,
      }),
    );
    await expect(screen.getByLabelText(/narration text/i)).toHaveValue(
      "Draft survives back navigation.",
    );
  });

  it("returns to scene graph on browser back with draft intact", async () => {
    const user = setupUser();
    const router = createMemoryRouter(
      [
        {
          path: "/stories/:storyId",
          element: <StoryWorkspaceLayout />,
          children: [
            { path: "scenes/:sceneId/beats", element: <StoryBeatWorkspacePage /> },
            { path: "scenes/:sceneId/beats/:beatId", element: <StoryBeatEditorPage /> },
          ],
        },
      ],
      {
        initialEntries: [
          "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats",
          "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats/story-ed-1_beat_1",
        ],
        initialIndex: 1,
      },
    );
    render(<RouterProvider router={router} />);

    await screen.findByText(/all changes saved/i);
    const narration = await screen.findByLabelText("Narration text", { exact: true });
    await user.type(narration, "Browser back draft.");
    expect(narration).toHaveFocus();
    expect(narration).toHaveValue("Browser back draft.");
    await waitFor(() => {
      expect(screen.getByText(/unsaved changes/i)).toBeInTheDocument();
    });

    await act(async () => {
      await router.navigate(-1);
    });

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats",
      );
      expect(screen.getByRole("region", { name: /scene workspace/i })).toBeInTheDocument();
    });
    expect(screen.getByText(/unsaved changes/i)).toBeInTheDocument();
    await user.click(
      within(screen.getByTestId("beat-canvas-toolbar")).getByRole("button", {
        name: /^open beat$/i,
      }),
    );
    await expect(screen.getByLabelText("Narration text", { exact: true })).toHaveValue(
      "Browser back draft.",
    );
    expect(screen.queryByText(SCENE_BEAT_EMPTY_COPY)).not.toBeInTheDocument();
  });

  it("shows error and back link when beat id is missing from the story", async () => {
    render(
      <RouterProvider
        router={workspaceRouter(
          "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats/unknown-beat",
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

  it("shows scene mismatch error and safe link to the beat scene graph", async () => {
    const documentWithOtherSceneBeat = {
      ...workspaceDocument,
      scenes: [
        ...workspaceDocument.scenes,
        {
          id: "story-ed-1_scene_2",
          title: "Scene two",
          entryBeatId: "story-ed-1_beat_3",
        },
      ],
      beats: [
        ...workspaceDocument.beats,
        {
          id: "story-ed-1_beat_3",
          sceneId: "story-ed-1_scene_2",
          kind: "narration",
          title: "Other scene beat",
          body: { text: "" },
        },
      ],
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
              properties: { storyId: "story-ed-1", errors: [], warnings: [] },
              links: [],
              actions: [],
            }),
          });
        }
        if (url.includes("/api/stories/story-ed-1")) {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              ...storyResource(),
              properties: {
                ...storyResource().properties,
                document: documentWithOtherSceneBeat,
              },
            }),
          });
        }
        return Promise.resolve({ ok: false, status: 404 });
      }),
    );

    render(
      <RouterProvider
        router={workspaceRouter(
          "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats/story-ed-1_beat_3",
        )}
      />,
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/does not belong to this scene/i);
    expect(screen.getByRole("link", { name: /open scene beat graph/i })).toHaveAttribute(
      "href",
      "/stories/story-ed-1/scenes/story-ed-1_scene_2/beats",
    );
  });

  it("renders narration beat with Attachments and Reactions complementary columns on desktop", async () => {
    render(
      <RouterProvider
        router={workspaceRouter(
          "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats/story-ed-1_beat_1",
        )}
      />,
    );

    await screen.findByRole("region", { name: /beat editor/i });
    expect(
      screen.getByRole("complementary", { name: /^attachments$/i }),
    ).toBeInTheDocument();
    const attributesColumn = screen.getByRole("complementary", {
      name: /^attributes$/i,
    });
    expect(attributesColumn).toBeInTheDocument();
    expect(within(attributesColumn).getByText(/^reactions$/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /add attachment/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /add reaction/i })).toBeInTheDocument();
  });

  it("shows Then readout matching the selected reaction option on narration beats", async () => {
    const user = setupUser();
    render(
      <RouterProvider
        router={workspaceRouter(
          "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats/story-ed-1_beat_1",
        )}
      />,
    );

    await screen.findByRole("button", { name: /add attachment/i });
    await user.click(screen.getByRole("button", { name: /add attachment/i }));
    await user.click(screen.getByRole("button", { name: /add reaction/i }));

    const then = screen.getByLabelText(/^then$/i);
    await user.selectOptions(then, "Start timer → Timer on this beat");
    expect(
      screen.getByText("Start timer → Timer on this beat", {
        selector: ".select-readout",
      }),
    ).toBeInTheDocument();
  });

  it("renders choice beat with Characters column and Extras helper on desktop", async () => {
    render(
      <RouterProvider
        router={workspaceRouter(
          "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats/story-ed-1_beat_2",
        )}
      />,
    );

    await screen.findByRole("region", { name: /beat editor/i });
    expect(screen.getByRole("button", { name: /add option/i })).toBeInTheDocument();
    const charactersColumn = screen.getByRole("complementary", { name: /^characters$/i });
    expect(
      within(charactersColumn).getByText(/choice beats have no attachments or reactions/i),
    ).toBeInTheDocument();
    expect(
      within(charactersColumn).getByRole("button", { name: /^create character$/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("complementary", { name: /^attributes$/i }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /add attachment/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^attachments$/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^reactions$/i)).not.toBeInTheDocument();
  });

  const twoSceneDocument = {
    ...workspaceDocument,
    scenes: [
      ...workspaceDocument.scenes,
      {
        id: "story-ed-1_scene_2",
        title: "Scene two",
        entryBeatId: "story-ed-1_beat_3",
      },
    ],
    beats: [
      ...workspaceDocument.beats,
      {
        id: "story-ed-1_beat_3",
        sceneId: "story-ed-1_scene_2",
        kind: "narration",
        title: "Harbor beat",
        body: { text: "" },
      },
    ],
  };

  function setupTwoSceneFetch() {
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
                storyId: "story-ed-1",
                errors: [],
                warnings: [blockingValidationWarning],
              },
              links: [],
              actions: [],
            }),
          });
        }
        if (url.includes("/api/stories/story-ed-1")) {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              ...storyResource(),
              properties: {
                ...storyResource().properties,
                document: twoSceneDocument,
              },
            }),
          });
        }
        return Promise.resolve({ ok: false, status: 404 });
      }),
    );
  }

  it("returns to the story act scene view when an act row is clicked", async () => {
    const user = setupUser();
    const router = createMemoryRouter(
      [
        {
          path: "/stories/:storyId",
          element: <StoryWorkspaceLayout />,
          children: [
            { index: true, element: <StoryWorkspacePage /> },
            { path: "scenes/:sceneId/beats", element: <StoryBeatWorkspacePage /> },
            {
              path: "scenes/:sceneId/beats/:beatId",
              element: <StoryBeatEditorPage />,
            },
          ],
        },
      ],
      {
        initialEntries: [
          "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats/story-ed-1_beat_1",
        ],
      },
    );
    render(<RouterProvider router={router} />);

    await screen.findByRole("region", { name: /beat editor/i });
    const outline = screen.getByRole("tree", { name: /outline/i });
    await user.click(
      within(outline).getByRole("button", {
        name: /act 1, go to act \/ scene graph/i,
      }),
    );
    await waitFor(() => {
      expect(screen.getByLabelText(/act and scene graph/i)).toBeInTheDocument();
    });
    expect(router.state.location.pathname).toBe("/stories/story-ed-1");
  });

  it("exits beat editor when another beat is single-clicked in the outline (BR-18)", async () => {
    setupTwoSceneFetch();
    const user = setupUser();
    const router = workspaceRouter(
      "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats/story-ed-1_beat_1",
    );
    render(<RouterProvider router={router} />);

    await screen.findByRole("region", { name: /beat editor/i });
    const outline = screen.getByRole("tree", { name: /outline/i });
    await user.click(within(outline).getByRole("button", { name: /^fork$/i }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats",
      );
    });
    expect(screen.getByRole("region", { name: /scene workspace/i })).toBeInTheDocument();
    expect(
      within(screen.getByRole("complementary", { name: /highlighted beat/i })).getByRole(
        "heading",
        { level: 3, name: /fork/i },
      ),
    ).toBeInTheDocument();
  });

  it("exits beat editor to scene graph with Sets open for scene-only set errors", async () => {
    const twoSceneDocument = {
      ...workspaceDocument,
      scenes: [
        workspaceDocument.scenes[0],
        {
          id: "story-ed-1_scene_2",
          title: "Scene 2",
          entryBeatId: "story-ed-1_beat_3",
          attachedSetIds: [],
        },
      ],
      beats: [
        ...workspaceDocument.beats,
        {
          id: "story-ed-1_beat_3",
          sceneId: "story-ed-1_scene_2",
          kind: "narration",
          title: "Harbor",
          body: { text: "" },
        },
      ],
      libraries: {
        ...workspaceDocument.libraries,
        sets: [{ id: "dock", name: "Dock", identity: { idOverride: false } }],
      },
    };
    const scene1WithSet = {
      ...twoSceneDocument,
      scenes: [
        {
          ...twoSceneDocument.scenes[0],
          attachedSetIds: ["dock"],
          activeSetId: "dock",
        },
        twoSceneDocument.scenes[1],
      ],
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
                storyId: "story-ed-1",
                errors: [
                  {
                    code: "SCENE_NO_ATTACHED_SETS",
                    message: "Scene 2 — add at least one attached set",
                    sceneId: "story-ed-1_scene_2",
                  },
                ],
                warnings: [],
              },
              links: [],
              actions: [],
            }),
          });
        }
        if (url.includes("/api/stories/story-ed-1")) {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              ...storyResource(),
              properties: {
                ...storyResource().properties,
                document: scene1WithSet,
              },
            }),
          });
        }
        return Promise.resolve({ ok: false, status: 404 });
      }),
    );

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

    const user = setupUser();
    const router = workspaceRouter(
      "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats/story-ed-1_beat_1",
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
        "/stories/story-ed-1/scenes/story-ed-1_scene_2/beats",
      );
    });
    expect(screen.queryByRole("region", { name: /beat editor/i })).not.toBeInTheDocument();
    const setsSummary = screen.getAllByText("Sets").find((node) => node.closest("summary"));
    expect(setsSummary?.closest("details")).toHaveAttribute("open");
  });

  it("exits beat editor to scene graph with Characters open for orphan character errors", async () => {
    const twoSceneDocument = {
      ...workspaceDocument,
      scenes: [
        {
          ...workspaceDocument.scenes[0],
          attachedCharacterIds: [],
        },
        {
          id: "story-ed-1_scene_2",
          title: "Scene 2",
          entryBeatId: "story-ed-1_beat_3",
          attachedCharacterIds: ["missing_hero"],
        },
      ],
      beats: [
        ...workspaceDocument.beats,
        {
          id: "story-ed-1_beat_3",
          sceneId: "story-ed-1_scene_2",
          kind: "narration",
          title: "Harbor",
          body: { text: "" },
        },
      ],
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
                storyId: "story-ed-1",
                errors: [
                  {
                    code: "SCENE_UNKNOWN_CHARACTER_ID",
                    message:
                      "Scene 2 — attached character missing_hero is missing from the story library",
                    sceneId: "story-ed-1_scene_2",
                  },
                ],
                warnings: [],
              },
              links: [],
              actions: [],
            }),
          });
        }
        if (url.includes("/api/stories/story-ed-1")) {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              ...storyResource(),
              properties: {
                ...storyResource().properties,
                document: twoSceneDocument,
              },
            }),
          });
        }
        return Promise.resolve({ ok: false, status: 404 });
      }),
    );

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

    const user = setupUser();
    const router = workspaceRouter(
      "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats/story-ed-1_beat_1",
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
        "/stories/story-ed-1/scenes/story-ed-1_scene_2/beats",
      );
    });
    expect(screen.queryByRole("region", { name: /beat editor/i })).not.toBeInTheDocument();
    const charactersSummary = screen
      .getAllByText(/^Characters/)
      .find((node) => node.closest("summary"));
    expect(charactersSummary?.closest("details")).toHaveAttribute("open");
  });

  it("exits beat editor when a validation issue is activated (BR-18)", async () => {
    setupTwoSceneFetch();
    const user = setupUser();
    const router = workspaceRouter(
      "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats/story-ed-1_beat_1",
    );
    render(<RouterProvider router={router} />);

    await screen.findByRole("region", { name: /validation/i });
    await user.click(
      screen.getByRole("button", {
        name: /warning — choice option has no goes to target/i,
      }),
    );

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats",
      );
    });
    expect(screen.queryByRole("region", { name: /beat editor/i })).not.toBeInTheDocument();
    expect(
      within(screen.getByRole("complementary", { name: /highlighted beat/i })).getByRole(
        "heading",
        { level: 3, name: /fork/i },
      ),
    ).toBeInTheDocument();
  });

  it("replaces beat URL when opening another beat in the same scene from beat editor", async () => {
    const user = setupUser();
    const router = createMemoryRouter(
      [
        {
          path: "/stories/:storyId",
          element: <StoryWorkspaceLayout />,
          children: [
            { path: "scenes/:sceneId/beats", element: <StoryBeatWorkspacePage /> },
            { path: "scenes/:sceneId/beats/:beatId", element: <StoryBeatEditorPage /> },
          ],
        },
      ],
      {
        initialEntries: [
          "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats",
          "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats/story-ed-1_beat_1",
        ],
        initialIndex: 1,
      },
    );
    render(<RouterProvider router={router} />);

    await screen.findByRole("region", { name: /beat editor/i });
    const outline = screen.getByRole("tree", { name: /outline/i });
    const forkLabel = within(outline).getByRole("button", { name: /^fork$/i });
    await user.click(
      within(forkLabel.parentElement as HTMLElement).getByRole("button", {
        name: /^open beat$/i,
      }),
    );

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats/story-ed-1_beat_2",
      );
    });

    await act(async () => {
      await router.navigate(-1);
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats",
      );
    });
  });

  it("returns to prior scene graph on browser back after cross-scene open from beat editor (T-18)", async () => {
    setupTwoSceneFetch();
    const user = setupUser();
    const router = createMemoryRouter(
      [
        {
          path: "/stories/:storyId",
          element: <StoryWorkspaceLayout />,
          children: [
            { path: "scenes/:sceneId/beats", element: <StoryBeatWorkspacePage /> },
            { path: "scenes/:sceneId/beats/:beatId", element: <StoryBeatEditorPage /> },
          ],
        },
      ],
      {
        initialEntries: [
          "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats",
          "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats/story-ed-1_beat_1",
        ],
        initialIndex: 1,
      },
    );
    render(<RouterProvider router={router} />);

    const narration = await screen.findByLabelText(/narration text/i);
    await user.type(narration, "Cross-scene draft.");
    expect(screen.getByText(/unsaved changes/i)).toBeInTheDocument();

    const outline = screen.getByRole("tree", { name: /outline/i });
    const harborLabel = within(outline).getByRole("button", { name: /^harbor beat$/i });
    await user.click(
      within(harborLabel.parentElement as HTMLElement).getByRole("button", {
        name: /^open beat$/i,
      }),
    );

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        "/stories/story-ed-1/scenes/story-ed-1_scene_2/beats/story-ed-1_beat_3",
      );
    });

    await act(async () => {
      await router.navigate(-1);
    });

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats",
      );
      expect(screen.getByRole("region", { name: /scene workspace/i })).toBeInTheDocument();
    });
    expect(screen.getByText(/unsaved changes/i)).toBeInTheDocument();
    await user.click(
      within(screen.getByTestId("beat-canvas-toolbar")).getByRole("button", {
        name: /^open beat$/i,
      }),
    );
    await expect(screen.getByLabelText(/narration text/i)).toHaveValue("Cross-scene draft.");
  });

  it("create on beat editor mirrors cast on scene beat graph after back navigation", async () => {
    const user = setupUser();
    const router = workspaceRouter(
      "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats/story-ed-1_beat_1",
    );
    render(<RouterProvider router={router} />);

    await screen.findByRole("region", { name: /beat editor/i });
    const attachmentsColumn = screen.getByRole("complementary", {
      name: /^attachments$/i,
    });
    await user.click(
      within(attachmentsColumn).getByRole("button", { name: /^create character$/i }),
    );
    const dialog = screen.getByRole("dialog", { name: /^create character$/i });
    const dialogScope = within(dialog);
    await user.type(dialogScope.getByLabelText(/^name$/i), "River");
    await user.click(dialogScope.getByRole("button", { name: /^create character$/i }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        "/stories/story-ed-1/scenes/story-ed-1_scene_1/characters/river",
      );
    });

    const backToBeat = screen.queryByRole("link", { name: /back to beat/i });
    if (backToBeat) {
      await user.click(backToBeat);
      await waitFor(() => {
        expect(router.state.location.pathname).toBe(
          "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats/story-ed-1_beat_1",
        );
      });
    }

    await user.click(screen.getByRole("link", { name: /back to scene graph/i }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats",
      );
    });

    const beatGraphColumn = screen.getByRole("complementary", { name: /beat graph/i });
    expect(within(beatGraphColumn).getByText("river", { exact: true })).toBeVisible();
  });

  it("keeps narration field focused while typing multiple characters", async () => {
    const user = setupUser();
    render(
      <RouterProvider
        router={workspaceRouter(
          "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats/story-ed-1_beat_1",
        )}
      />,
    );

    const narration = await screen.findByLabelText(/narration text/i);
    await user.type(narration, "ab");
    expect(narration).toHaveFocus();
    expect(narration).toHaveValue("ab");
  });
});

describe("StoryBeatEditorPage desktop layout", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    setupFetch();
    vi.spyOn(authContext, "useAuth").mockReturnValue({
      status: "signed-in",
      me: meDocument,
      sessionExpiryPending: false,
      signOut: vi.fn(),
    } as authContext.AuthContextValue);
    stubContainerStackLayout(false);
  });

  it("uses a row workspace shell with outline beside the beat editor", async () => {
    render(
      <RouterProvider
        router={workspaceRouter(
          "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats/story-ed-1_beat_1",
        )}
      />,
    );

    await screen.findByRole("region", { name: /beat editor/i });

    const outline = screen.getByRole("tree", { name: /outline/i });
    const beatEditor = screen.getByRole("region", { name: /beat editor/i });
    expect(outline).toBeVisible();
    expect(beatEditor).toBeVisible();
    expect(outline.contains(beatEditor)).toBe(false);
    expect(screen.queryByRole("button", { name: /^outline$/i })).not.toBeInTheDocument();
  });
});

function stubContainerStackLayout(matches: boolean) {
  const stackQuery = "(max-width: 1023px)";
  const mobileQuery = "(max-width: 767px)";
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches:
        query === stackQuery ? matches : query === mobileQuery ? matches : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe("StoryBeatEditorPage stacked layout", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    setupFetch();
    vi.spyOn(authContext, "useAuth").mockReturnValue({
      status: "signed-in",
      me: meDocument,
      sessionExpiryPending: false,
      signOut: vi.fn(),
    } as authContext.AuthContextValue);

    Object.defineProperty(window, "innerWidth", {
      writable: true,
      configurable: true,
      value: 375,
    });
    stubContainerStackLayout(true);
  });

  it("shows back link, in-flow Outline, and collapsed attachment/reaction accordions for narration", async () => {
    render(
      <RouterProvider
        router={workspaceRouter(
          "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats/story-ed-1_beat_1",
        )}
      />,
    );

    await screen.findByRole("region", { name: /beat editor/i });

    expect(
      screen.getByRole("link", { name: /back to scene graph/i }).closest("a"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^outline$/i })).toBeInTheDocument();
    expect(screen.queryByRole("tree", { name: /outline/i })).not.toBeInTheDocument();

    const charactersAccordion = screen.getByText(/^characters$/i).closest("details");
    expect(charactersAccordion).toBeTruthy();
    expect(charactersAccordion).not.toHaveAttribute("open");

    const attachmentsAccordion = screen
      .getByText(/^attachments$/i)
      .closest("details");
    expect(attachmentsAccordion).toBeTruthy();
    expect(attachmentsAccordion).not.toHaveAttribute("open");
    expect(
      charactersAccordion!.compareDocumentPosition(attachmentsAccordion!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: /add attachment/i }),
    ).not.toBeInTheDocument();

    const reactionsAccordion = screen.getByText(/^reactions$/i).closest("details");
    expect(reactionsAccordion).toBeTruthy();
    expect(reactionsAccordion).not.toHaveAttribute("open");
    expect(screen.queryByRole("button", { name: /add reaction/i })).not.toBeInTheDocument();

    expect(screen.getByRole("button", { name: /^collapse$/i })).toHaveClass("min-h-11");
  });

  it("omits attachment and reaction accordions for choice beats", async () => {
    render(
      <RouterProvider
        router={workspaceRouter(
          "/stories/story-ed-1/scenes/story-ed-1_scene_1/beats/story-ed-1_beat_2",
        )}
      />,
    );

    await screen.findByRole("region", { name: /beat editor/i });
    expect(screen.getByRole("button", { name: /add option/i })).toBeInTheDocument();
    expect(screen.getByText(/^characters$/i).closest("details")).toBeTruthy();
    expect(screen.queryByText(/^attachments$/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/^reactions$/i)).not.toBeInTheDocument();
    expect(
      screen.queryByText(/choice beats have no attachments or reactions/i),
    ).not.toBeInTheDocument();
  });
});