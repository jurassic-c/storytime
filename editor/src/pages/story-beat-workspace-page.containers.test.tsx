import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as authContext from "@/auth/auth-context";
import { SCENE_BEAT_EMPTY_COPY } from "@/features/story-workspace/containers/scene-beat-summary";
import { StoryWorkspaceRoutes } from "@/test/render-with-story-workspace-session";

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
  id: "story-sc-1",
  title: "Untitled story",
  version: "1.0.0",
  entry: {
    actId: "story-sc-1_act_1",
    sceneId: "story-sc-1_scene_1",
    beatId: "story-sc-1_beat_1",
  },
  acts: [{ id: "story-sc-1_act_1", title: "Act 1", order: 1 }],
  scenes: [
    {
      id: "story-sc-1_scene_1",
      title: "Scene entry",
      entryBeatId: "story-sc-1_beat_1",
    },
  ],
  beats: [
    {
      id: "story-sc-1_beat_1",
      sceneId: "story-sc-1_scene_1",
      kind: "narration",
      title: "Entry beat",
      body: { text: "" },
    },
  ],
  edges: {
    actScene: [
      {
        id: "story-sc-1_edge_act_scene",
        fromActId: "story-sc-1_act_1",
        toSceneId: "story-sc-1_scene_1",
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
      id: "story-sc-1",
      title: "Untitled story",
      version: "1.0.0",
      document: minimalDocument,
    },
    links: [],
    actions: [],
  };
}

describe("StoryBeatWorkspacePage scene container", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => storyResource(),
      }),
    );
    vi.spyOn(authContext, "useAuth").mockReturnValue({
      status: "signed-in",
      me: meDocument,
      sessionExpiryPending: false,
      signOut: vi.fn(),
    } as authContext.AuthContextValue);
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation(() => ({
        matches: false,
        media: "",
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  it("uses highlighted beat summary without desktop inspector", async () => {
    render(
      <StoryWorkspaceRoutes initialEntry="/stories/story-sc-1/scenes/story-sc-1_scene_1/beats" />,
    );

    await screen.findByRole("region", { name: /scene workspace/i });
    expect(screen.queryByRole("complementary", { name: /inspector/i })).not.toBeInTheDocument();

    const summary = screen.getByRole("complementary", { name: /highlighted beat/i });
    expect(within(summary).getByRole("heading", { level: 3, name: /entry beat/i })).toBeInTheDocument();
    expect(within(summary).queryByLabelText(/narration text/i)).not.toBeInTheDocument();
  });

  it("shows beat graph helper copy in the left complementary column", async () => {
    render(
      <StoryWorkspaceRoutes initialEntry="/stories/story-sc-1/scenes/story-sc-1_scene_1/beats" />,
    );
    await screen.findByRole("region", { name: /scene workspace/i });
    const beatGraph = screen.getByRole("complementary", { name: /beat graph/i });
    expect(within(beatGraph).getByText(/select a beat to highlight it/i)).toBeInTheDocument();
    expect(within(beatGraph).getByLabelText(/^name/i)).toBeInTheDocument();
    expect(SCENE_BEAT_EMPTY_COPY).toBeTruthy();
  });
});