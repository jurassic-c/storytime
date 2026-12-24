import { render, screen, waitFor } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as authContext from "@/auth/auth-context";
import { useStoryWorkspaceResource } from "@/hooks/use-story-workspace-resource";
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

function storyResource(storyKey: string, title: string) {
  return {
    class: ["story"],
    properties: {
      id: storyKey,
      title,
      version: "1.0.0",
      updatedAt: "2026-12-08T20:00:00.000Z",
      document: {
        formatVersion: 1,
        id: storyKey,
        title,
        version: "1.0.0",
        entry: {
          actId: `${storyKey}_act_1`,
          sceneId: `${storyKey}_scene_1`,
          beatId: `${storyKey}_beat_1`,
        },
        acts: [{ id: `${storyKey}_act_1`, title: "Act 1", order: 1 }],
        scenes: [
          {
            id: `${storyKey}_scene_1`,
            title: "Scene entry",
            entryBeatId: `${storyKey}_beat_1`,
          },
        ],
        beats: [
          {
            id: `${storyKey}_beat_1`,
            sceneId: `${storyKey}_scene_1`,
            kind: "narration",
            title: "Entry beat",
            body: { text: "" },
          },
        ],
        edges: {
          actScene: [
            {
              id: `${storyKey}_edge_act_scene`,
              fromActId: `${storyKey}_act_1`,
              toSceneId: `${storyKey}_scene_1`,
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

function StoryTitleProbe() {
  const { storyTitle } = useStoryWorkspaceResource();
  return <p data-testid="story-title">{storyTitle}</p>;
}

describe("useStoryWorkspaceResource", () => {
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

  it("ignores stale fetch responses when story id changes quickly", async () => {
    let resolveStoryA: (value: Response) => void = () => undefined;
    const storyAPromise = new Promise<Response>((resolve) => {
      resolveStoryA = resolve;
    });

    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/stories/story-a") {
        return storyAPromise;
      }
      if (url === "/api/stories/story-b") {
        return Promise.resolve({
          ok: true,
          json: async () => storyResource("story-b", "Story B wins"),
        });
      }
      return Promise.resolve({ ok: false, status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    function SwitchStories() {
      return (
        <>
          <StoryTitleProbe />
          <Link to="/stories/story-a">Story A</Link>
          <Link to="/stories/story-b">Story B</Link>
        </>
      );
    }

    render(
      <MemoryRouter initialEntries={["/stories/story-a"]}>
        <Routes>
          <Route path="/stories/:storyId" element={<StoryWorkspaceLayout />}>
            <Route index element={<SwitchStories />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/stories/story-a",
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      );
    });

    const user = setupUser();
    await user.click(screen.getByRole("link", { name: /story b/i }));

    await waitFor(() => {
      expect(screen.getByTestId("story-title")).toHaveTextContent("Story B wins");
    });

    resolveStoryA({
      ok: true,
      json: async () => storyResource("story-a", "Story A stale"),
    } as Response);

    await waitFor(() => {
      expect(screen.getByTestId("story-title")).toHaveTextContent("Story B wins");
    });
  });
});