import { render, screen, waitFor } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as authContext from "@/auth/auth-context";
import { useStoryWorkspaceResource } from "@/hooks/use-story-workspace-resource";
import { StoryWorkspaceLayout } from "@/pages/story-workspace-layout";
import {
  StoryWorkspaceSessionProvider,
  useStoryWorkspaceSession,
} from "@/state/story-workspace-session";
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

function storyResource(storyKey: string) {
  return {
    class: ["story"],
    properties: {
      id: storyKey,
      title: `Story ${storyKey}`,
      version: "1.0.0",
      updatedAt: "2026-12-08T20:00:00.000Z",
      document: {
        ...minimalDocument,
        id: storyKey,
        title: `Story ${storyKey}`,
      },
    },
    links: [{ rel: ["self"], href: `/api/stories/${storyKey}` }],
    actions: [
      {
        name: "updateStory",
        method: "PUT",
        href: `/api/stories/${storyKey}`,
      },
    ],
  };
}

function SessionStoryLoader({ children }: { children: React.ReactNode }) {
  useStoryWorkspaceResource();
  return <>{children}</>;
}

function SessionProbe() {
  const { storyDocument, storyTitle, setStoryTitle } = useStoryWorkspaceSession();
  return (
    <div>
      <p data-testid="session-title">{storyTitle}</p>
      <p data-testid="session-scene-count">
        {storyDocument?.scenes.length ?? 0}
      </p>
      <button type="button" onClick={() => setStoryTitle("Dirty draft")}>
        Mark dirty title
      </button>
    </div>
  );
}

function BeatRouteProbe() {
  return (
    <SessionStoryLoader>
      <SessionProbe />
      <Link to="/stories/story-ws-1">Back to story</Link>
    </SessionStoryLoader>
  );
}

describe("StoryWorkspaceSession", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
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

  it("retains in-memory document when navigating among story routes for the same story", async () => {
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/stories/story-ws-1") {
        return Promise.resolve({
          ok: true,
          json: async () => storyResource("story-ws-1"),
        });
      }
      return Promise.resolve({ ok: false, status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const user = setupUser();
    const StoryPage = () => (
      <SessionStoryLoader>
        <SessionProbe />
        <Link to="scenes/story-ws-1_scene_1/beats">Edit beats</Link>
      </SessionStoryLoader>
    );

    render(
      <StoryWorkspaceRoutes
        initialEntry="/stories/story-ws-1"
        storyIndex={<StoryPage />}
        beatPage={<BeatRouteProbe />}
      />,
    );

    await screen.findByTestId("session-title");
    await user.click(screen.getByRole("button", { name: /mark dirty title/i }));
    expect(screen.getByTestId("session-title")).toHaveTextContent("Dirty draft");

    await user.click(screen.getByRole("link", { name: /edit beats/i }));
    await screen.findByRole("link", { name: /back to story/i });
    expect(screen.getByTestId("session-title")).toHaveTextContent("Dirty draft");
  });

  it("refetches when story id changes", async () => {
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/stories/story-a") {
        return Promise.resolve({
          ok: true,
          json: async () => storyResource("story-a"),
        });
      }
      if (url === "/api/stories/story-b") {
        return Promise.resolve({
          ok: true,
          json: async () => storyResource("story-b"),
        });
      }
      return Promise.resolve({ ok: false, status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    function SwitchStoryLinks() {
      return (
        <SessionStoryLoader>
          <SessionProbe />
          <Link to="/stories/story-a">Story A</Link>
          <Link to="/stories/story-b">Story B</Link>
        </SessionStoryLoader>
      );
    }

    render(
      <StoryWorkspaceRoutes initialEntry="/stories/story-a" storyIndex={<SwitchStoryLinks />} />,
    );

    await screen.findByTestId("session-title");
    expect(screen.getByTestId("session-title")).toHaveTextContent("Story story-a");

    const user = setupUser();
    await user.click(screen.getByRole("link", { name: /story b/i }));
    await waitFor(() => {
      expect(screen.getByTestId("session-title")).toHaveTextContent("Story story-b");
    });
    expect(screen.queryByText("Story story-a")).not.toBeInTheDocument();
  });

  it("clears in-memory document when leaving the story layout", async () => {
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/stories/story-ws-1") {
        return Promise.resolve({
          ok: true,
          json: async () => storyResource("story-ws-1"),
        });
      }
      return Promise.resolve({ ok: false, status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    function OutsideStoryList() {
      return <p>Stories list</p>;
    }

    render(
      <MemoryRouter initialEntries={["/stories/story-ws-1"]}>
        <Routes>
          <Route path="/stories" element={<OutsideStoryList />} />
          <Route path="/stories/:storyId" element={<StoryWorkspaceLayout />}>
            <Route
              index
              element={
                <SessionStoryLoader>
                  <SessionProbe />
                  <Link to="/stories">Leave story</Link>
                </SessionStoryLoader>
              }
            />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByTestId("session-title");
    const user = setupUser();
    await user.click(screen.getByRole("button", { name: /mark dirty title/i }));
    await user.click(screen.getByRole("link", { name: /leave story/i }));
    expect(await screen.findByText(/stories list/i)).toBeInTheDocument();

    render(
      <MemoryRouter initialEntries={["/stories/story-ws-1"]}>
        <Routes>
          <Route path="/stories/:storyId" element={<StoryWorkspaceLayout />}>
            <Route
              index
              element={
                <SessionStoryLoader>
                  <SessionProbe />
                </SessionStoryLoader>
              }
            />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByTestId("session-title");
    expect(screen.getByTestId("session-title")).toHaveTextContent("Story story-ws-1");
    expect(screen.getByTestId("session-title")).not.toHaveTextContent("Dirty draft");
  });

  it("clears session on sign-out", async () => {
    let authStatus: authContext.AuthStatus = "signed-in";
    vi.spyOn(authContext, "useAuth").mockImplementation(() => ({
      status: authStatus,
      entry: null,
      me: meDocument,
      refreshEntry: vi.fn().mockResolvedValue(undefined),
      setSignedInEntry: vi.fn().mockResolvedValue(undefined),
      signOut: vi.fn().mockResolvedValue(undefined),
      sessionExpiryPending: false,
      acknowledgeSessionExpiry: vi.fn(),
    }));

    function SignOutProbe() {
      const session = useStoryWorkspaceSession();
      return (
        <div>
          <p data-testid="session-title">{session.storyTitle}</p>
          <button type="button" onClick={() => session.setStoryTitle("Dirty draft")}>
            Mark dirty title
          </button>
        </div>
      );
    }

    const { rerender } = render(
      <StoryWorkspaceSessionProvider>
        <SignOutProbe />
      </StoryWorkspaceSessionProvider>,
    );

    const user = setupUser();
    await user.click(screen.getByRole("button", { name: /mark dirty title/i }));
    expect(screen.getByTestId("session-title")).toHaveTextContent("Dirty draft");

    authStatus = "unsigned";
    rerender(
      <StoryWorkspaceSessionProvider>
        <SignOutProbe />
      </StoryWorkspaceSessionProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("session-title")).toHaveTextContent("Untitled story");
    });
  });
});