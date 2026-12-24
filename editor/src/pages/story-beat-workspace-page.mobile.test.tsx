import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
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

const minimalDocument = {
  formatVersion: 1,
  id: "story-m-1",
  title: "Untitled story",
  version: "1.0.0",
  entry: {
    actId: "story-m-1_act_1",
    sceneId: "story-m-1_scene_1",
    beatId: "story-m-1_beat_1",
  },
  acts: [{ id: "story-m-1_act_1", title: "Act 1", order: 1 }],
  scenes: [
    {
      id: "story-m-1_scene_1",
      title: "Scene 1",
      entryBeatId: "story-m-1_beat_1",
    },
  ],
  beats: [
    {
      id: "story-m-1_beat_1",
      sceneId: "story-m-1_scene_1",
      kind: "narration",
      title: "Bridge watch",
      body: { text: "Hello" },
    },
  ],
  edges: {
    actScene: [
      {
        id: "story-m-1_edge_act_scene",
        fromActId: "story-m-1_act_1",
        toSceneId: "story-m-1_scene_1",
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
      id: "story-m-1",
      title: "Untitled story",
      version: "1.0.0",
      document: minimalDocument,
    },
    links: [
      {
        rel: ["validation"],
        href: "/api/stories/story-m-1/validation",
      },
    ],
    actions: [
      {
        name: "updateStory",
        method: "PUT",
        href: "/api/stories/story-m-1",
      },
    ],
  };
}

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

function renderSceneBeatRoutes() {
  return render(
    <MemoryRouter initialEntries={["/stories/story-m-1/scenes/story-m-1_scene_1/beats"]}>
      <Routes>
        <Route path="/stories/:storyId" element={<StoryWorkspaceLayout />}>
          <Route path="scenes/:sceneId/beats" element={<StoryBeatWorkspacePage />} />
          <Route
            path="scenes/:sceneId/beats/:beatId"
            element={<StoryBeatEditorPage />}
          />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("StoryBeatWorkspacePage stacked layout", () => {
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
              properties: { storyId: "story-m-1", errors: [], warnings: [] },
              links: [],
              actions: [],
            }),
          });
        }
        if (url.includes("/api/stories/story-m-1")) {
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
      value: 375,
    });

    stubContainerStackLayout(true);
  });

  it("does not open an inspector dialog when selecting a beat", async () => {
    const user = setupUser();
    renderSceneBeatRoutes();

    await screen.findByLabelText(/scene beat graph/i);
    await user.click(screen.getByRole("button", { name: /^outline$/i }));
    await user.click(screen.getByRole("button", { name: /^bridge watch$/i }));

    expect(screen.queryByRole("dialog", { name: /inspector/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /close inspector/i })).not.toBeInTheDocument();
  });

  it("shows a collapsed Highlighted beat accordion with read-only summary", async () => {
    const user = setupUser();
    renderSceneBeatRoutes();

    await screen.findByLabelText(/scene beat graph/i);

    const accordion = screen.getByText(/highlighted beat — bridge watch/i).closest("details");
    expect(accordion).toBeTruthy();
    expect(accordion).not.toHaveAttribute("open");
    expect(screen.queryByTestId("scene-beat-summary-content")).not.toBeInTheDocument();

    await user.click(screen.getByText(/highlighted beat — bridge watch/i));
    expect(screen.getByTestId("scene-beat-summary-content")).toBeInTheDocument();
    expect(screen.getByText(/narration beat · story-m-1_beat_1/i)).toBeInTheDocument();
  });

  it("navigates to the beat editor route from Open beat", async () => {
    const user = setupUser();
    renderSceneBeatRoutes();

    await screen.findByLabelText(/scene beat graph/i);
    await user.click(screen.getByRole("button", { name: /^open beat$/i }));

    expect(await screen.findByRole("region", { name: /beat editor/i })).toBeInTheDocument();
  });
});