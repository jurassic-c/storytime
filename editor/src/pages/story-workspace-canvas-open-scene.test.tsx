import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as authContext from "@/auth/auth-context";
import { StoryWorkspaceRoutes } from "@/test/render-with-story-workspace-session";
import { setupUser } from "@/test/setup-user";

vi.mock("@/features/story-workspace/act-scene-canvas", () => ({
  ActSceneCanvas: ({
    onOpenScene,
  }: {
    onOpenScene?: (sceneId: string) => void;
  }) => (
    <button type="button" onClick={() => onOpenScene?.("story-ws-1_scene_1")}>
      Open scene from canvas
    </button>
  ),
}));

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
      kind: "narration" as const,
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

describe("StoryWorkspacePage canvas scene open", () => {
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

  it("navigates to the scene beat graph when the canvas opens a scene", async () => {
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
    await user.click(screen.getByRole("button", { name: /open scene from canvas/i }));
    expect(await screen.findByText(/beat graph placeholder/i)).toBeInTheDocument();
  });
});