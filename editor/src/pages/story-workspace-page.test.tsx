import { render, screen, waitFor, within } from "@testing-library/react";
import { useEffect } from "react";
import { Link } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as authContext from "@/auth/auth-context";
import { StoryWorkspacePage } from "@/pages/story-workspace-page";
import { useStoryWorkspaceSession } from "@/state/story-workspace-session";
import { StoryWorkspaceRoutes } from "@/test/render-with-story-workspace-session";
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
      body: { text: "" },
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

function stubContainerStackLayout(matches: boolean) {
  const stackQuery = "(max-width: 1023px)";
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === stackQuery ? matches : false,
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

const twoSceneDocument = {
  ...minimalDocument,
  scenes: [
    {
      id: "story-ws-1_scene_1",
      title: "Scene entry",
      entryBeatId: "story-ws-1_beat_1",
    },
    {
      id: "story-ws-1_scene_2",
      title: "Scene two",
      entryBeatId: "story-ws-1_beat_2",
    },
  ],
  beats: [
    ...(minimalDocument.beats as typeof minimalDocument.beats),
    {
      id: "story-ws-1_beat_2",
      sceneId: "story-ws-1_scene_2",
      kind: "narration" as const,
      title: "Beat two",
      body: { text: "" },
    },
  ],
  edges: {
    ...minimalDocument.edges,
    actScene: [
      ...(minimalDocument.edges.actScene as typeof minimalDocument.edges.actScene),
      {
        id: "story-ws-1_edge_act_scene_2",
        fromActId: "story-ws-1_act_1",
        toSceneId: "story-ws-1_scene_2",
      },
    ],
  },
};

function storyResource(overrides?: {
  actions?: Array<{ name: string; method: string; href: string }>;
  title?: string;
  document?: typeof minimalDocument;
}) {
  const document = overrides?.document ?? minimalDocument;
  return {
    class: ["story"],
    properties: {
      id: "story-ws-1",
      title: overrides?.title ?? "Untitled story",
      version: "1.0.0",
      updatedAt: "2026-12-08T20:00:00.000Z",
      document: {
        ...document,
        title: overrides?.title ?? "Untitled story",
      },
    },
    links: [{ rel: ["self"], href: "/api/stories/story-ws-1" }],
    actions: overrides?.actions ?? [
      {
        name: "updateStory",
        method: "PUT",
        href: "/api/stories/story-ws-1",
      },
    ],
  };
}

describe("StoryWorkspacePage", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    stubContainerStackLayout(false);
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

  it("shows saved status on load and seeded outline when updateStory is present", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/stories/story-ws-1") {
          return Promise.resolve({
            ok: true,
            json: async () => storyResource(),
          });
        }
        return Promise.resolve({ ok: false, status: 404 });
      }),
    );

    render(<StoryWorkspaceRoutes initialEntry="/stories/story-ws-1" />);

    expect(await screen.findByText(/all changes saved/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^save$/i })).toBeDisabled();
    const outline = screen.getByRole("tree", { name: /outline/i });
    expect(outline).toHaveTextContent("Act 1");
    expect(outline).toHaveTextContent("Scene entry");
  });

  it("hides Save when updateStory action is absent", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/stories/story-ws-1") {
          return Promise.resolve({
            ok: true,
            json: async () => storyResource({ actions: [] }),
          });
        }
        return Promise.resolve({ ok: false, status: 404 });
      }),
    );

    render(<StoryWorkspaceRoutes initialEntry="/stories/story-ws-1" />);

    await screen.findByRole("tree", { name: /outline/i });
    expect(screen.queryByRole("button", { name: /^save$/i })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /story settings/i }),
    ).not.toBeInTheDocument();
  });

  it("saves title changes and shows all changes saved", async () => {
    const user = setupUser();
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/stories/story-ws-1" && (!init?.method || init.method === "GET")) {
        return Promise.resolve({
          ok: true,
          json: async () => storyResource(),
        });
      }
      if (url === "/api/stories/story-ws-1" && init?.method === "PUT") {
        return Promise.resolve({
          ok: true,
          json: async () =>
            storyResource({
              title: "Moonlit Crossing",
            }),
        });
      }
      return Promise.resolve({ ok: false, status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<StoryWorkspaceRoutes initialEntry="/stories/story-ws-1" />);

    await screen.findByText(/all changes saved/i);
    await user.click(screen.getByRole("button", { name: /story settings/i }));
    const titleField = screen.getByLabelText(/^name/i);
    await user.clear(titleField);
    await user.type(titleField, "Moonlit Crossing");
    await user.click(screen.getByRole("button", { name: /^close$/i }));

    expect(screen.getByText(/unsaved changes/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => {
      expect(screen.getByText(/all changes saved/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/unsaved changes/i)).not.toBeInTheDocument();
  });

  it("adds a scene with a seeded entry beat and enables save", async () => {
    const user = setupUser();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/stories/story-ws-1") {
          return Promise.resolve({
            ok: true,
            json: async () => storyResource(),
          });
        }
        return Promise.resolve({ ok: false, status: 404 });
      }),
    );

    render(<StoryWorkspaceRoutes initialEntry="/stories/story-ws-1" />);

    await screen.findByText(/all changes saved/i);
    await user.click(screen.getByTestId("add-scene"));
    const outline = screen.getByRole("tree", { name: /outline/i });
    expect(outline).toHaveTextContent("Scene 2");
    expect(outline).toHaveTextContent(/entry beat/i);
    expect(screen.getByText(/unsaved changes/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/entry beat/i)).toBeInTheDocument();
  });

  it("keeps the selected scene after returning from the beat route", async () => {
    const user = setupUser();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/stories/story-ws-1") {
          return Promise.resolve({
            ok: true,
            json: async () => storyResource({ document: twoSceneDocument }),
          });
        }
        return Promise.resolve({ ok: false, status: 404 });
      }),
    );

    render(
      <StoryWorkspaceRoutes
        initialEntry="/stories/story-ws-1"
        beatPage={
          <div>
            <Link to="/stories/story-ws-1">Back to Act / Scene</Link>
          </div>
        }
      />,
    );

    await screen.findByText(/all changes saved/i);
    const outline = screen.getByRole("tree", { name: /outline/i });
    await user.click(within(outline).getByRole("button", { name: /^scene entry$/i }));
    expect(screen.getByLabelText(/^name/i)).toHaveValue("Scene entry");

    await user.click(screen.getByRole("button", { name: /edit beats/i }));
    await user.click(screen.getByRole("link", { name: /back to act \/ scene/i }));

    await screen.findByRole("region", { name: /story workspace/i });
    expect(screen.getByLabelText(/^name/i)).toHaveValue("Scene entry");
    const outlineAfterReturn = screen.getByRole("tree", { name: /outline/i });
    expect(
      within(outlineAfterReturn).getByRole("button", { name: /^scene entry$/i }),
    ).toHaveAttribute("aria-current", "true");
  });

  it("shows act Attributes when an act row is clicked", async () => {
    const user = setupUser();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/stories/story-ws-1") {
          return Promise.resolve({
            ok: true,
            json: async () => storyResource(),
          });
        }
        return Promise.resolve({ ok: false, status: 404 });
      }),
    );

    render(<StoryWorkspaceRoutes initialEntry="/stories/story-ws-1" />);

    await screen.findByText(/all changes saved/i);
    const outline = screen.getByRole("tree", { name: /outline/i });
    await user.click(within(outline).getByRole("button", { name: /^scene entry$/i }));
    await user.click(
      within(outline).getByRole("button", {
        name: /act 1, go to act \/ scene graph/i,
      }),
    );
    expect(screen.getByLabelText(/act and scene graph/i)).toBeInTheDocument();
    expect(
      within(outline).getByRole("button", { name: /act 1, go to act \/ scene graph/i }),
    ).toHaveAttribute("aria-current", "true");
    expect(
      within(outline).getByRole("button", { name: /^scene entry$/i }),
    ).not.toHaveAttribute("aria-current");
    expect(screen.getByText(/scenes in this act are edited on the canvas/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^name/i)).toBeInTheDocument();
  });

  it("navigates to beat graph route from Edit beats", async () => {
    const user = setupUser();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/stories/story-ws-1") {
          return Promise.resolve({
            ok: true,
            json: async () => storyResource(),
          });
        }
        return Promise.resolve({ ok: false, status: 404 });
      }),
    );

    render(
      <StoryWorkspaceRoutes
        initialEntry="/stories/story-ws-1"
        beatPage={<div>Beat graph placeholder</div>}
      />,
    );

    await screen.findByText(/all changes saved/i);
    await user.click(screen.getByRole("button", { name: /edit beats/i }));
    expect(await screen.findByText(/beat graph placeholder/i)).toBeInTheDocument();
  });

  it("shows save failure alert and retains local edits", async () => {
    const user = setupUser();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url === "/api/stories/story-ws-1" && (!init?.method || init.method === "GET")) {
          return Promise.resolve({
            ok: true,
            json: async () => storyResource(),
          });
        }
        if (url === "/api/stories/story-ws-1" && init?.method === "PUT") {
          return Promise.resolve({ ok: false, status: 500 });
        }
        return Promise.resolve({ ok: false, status: 404 });
      }),
    );

    render(<StoryWorkspaceRoutes initialEntry="/stories/story-ws-1" />);

    await screen.findByText(/all changes saved/i);
    await user.click(screen.getByRole("button", { name: /story settings/i }));
    const titleField = screen.getByLabelText(/^name/i);
    await user.clear(titleField);
    await user.type(titleField, "Moonlit Crossing");
    await user.click(screen.getByRole("button", { name: /^close$/i }));
    await user.click(screen.getByRole("button", { name: /^save$/i }));

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent(/couldn’t save your story/i);
    expect(screen.getByText(/unsaved changes/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /story settings/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /story settings/i }));
    expect(screen.getByLabelText(/^name/i)).toHaveValue("Moonlit Crossing");
  });

  it("renders scene fields in Selected scene container without legacy SceneInspector", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/stories/story-ws-1") {
          return Promise.resolve({
            ok: true,
            json: async () => storyResource(),
          });
        }
        return Promise.resolve({ ok: false, status: 404 });
      }),
    );

    render(<StoryWorkspaceRoutes initialEntry="/stories/story-ws-1" />);

    await screen.findByRole("region", { name: /story workspace/i });
    expect(screen.getByLabelText(/selected scene/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^name/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/display title/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: /inspector/i })).not.toBeInTheDocument();
    expect(screen.getByText(/acts group scenes on the canvas/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /edit beats/i })).toHaveAttribute(
      "aria-description",
      "Opens the scene beat graph for this scene.",
    );
    expect(
      screen.getByText(/opens the scene beat graph for this scene/i),
    ).toBeInTheDocument();
  });

  it("shows empty Scene group copy when no scene is selected", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/stories/story-ws-1") {
          return Promise.resolve({
            ok: true,
            json: async () => storyResource(),
          });
        }
        return Promise.resolve({ ok: false, status: 404 });
      }),
    );

    function StoryPageWithoutSceneSelection() {
      const { setSelectedSceneId, setSelectedActId, loadPhase } = useStoryWorkspaceSession();
      useEffect(() => {
        if (loadPhase === "ready") {
          setSelectedSceneId(null);
          setSelectedActId(null);
        }
      }, [loadPhase, setSelectedActId, setSelectedSceneId]);
      return <StoryWorkspacePage />;
    }

    render(
      <StoryWorkspaceRoutes
        initialEntry="/stories/story-ws-1"
        storyIndex={<StoryPageWithoutSceneSelection />}
      />,
    );

    expect(
      await screen.findByText(/select an act or scene to edit name and id/i),
    ).toBeInTheDocument();
  });
});

describe("StoryWorkspacePage stacked layout", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    stubContainerStackLayout(true);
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
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/stories/story-ws-1") {
          return Promise.resolve({
            ok: true,
            json: async () => storyResource(),
          });
        }
        return Promise.resolve({ ok: false, status: 404 });
      }),
    );
  });

  it("omits inline outline and keeps Scene accordion collapsed with BR-16 fields inside", async () => {
    const user = setupUser();
    render(<StoryWorkspaceRoutes initialEntry="/stories/story-ws-1" />);

    await screen.findByRole("region", { name: /story workspace/i });
    expect(screen.queryByRole("tree", { name: /outline/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^name/i)).not.toBeInTheDocument();

    const accordion = screen
      .getByText(/scene — scene entry/i)
      .closest("details");
    expect(accordion).toBeTruthy();
    expect(accordion).not.toHaveAttribute("open");

    await user.click(screen.getByText(/scene — scene entry/i));
    expect(screen.queryByLabelText(/^name/i)).not.toBeInTheDocument();
    expect(screen.getByText(/scene entry — story opening scene/i)).toBeInTheDocument();
    await user.click(screen.getByText(/attributes — scene entry/i));
    expect(screen.getByLabelText(/^name/i)).toHaveValue("Scene entry");
    expect(screen.getByRole("button", { name: /edit beats/i })).toHaveAttribute(
      "aria-description",
      "Opens the scene beat graph for this scene.",
    );
    expect(
      screen.getByText(/opens the scene beat graph for this scene/i),
    ).toBeInTheDocument();
  });

  it("opens the outline sheet from the Outline FAB", async () => {
    const user = setupUser();
    render(<StoryWorkspaceRoutes initialEntry="/stories/story-ws-1" />);

    await screen.findByRole("region", { name: /story workspace/i });
    await user.click(screen.getByRole("button", { name: /^outline$/i }));
    expect(screen.getByRole("tree", { name: /outline/i })).toBeInTheDocument();
  });
});