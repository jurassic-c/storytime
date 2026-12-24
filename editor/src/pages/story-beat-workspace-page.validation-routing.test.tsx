import { render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as authContext from "@/auth/auth-context";
import { StoryBeatWorkspacePage } from "@/pages/story-beat-workspace-page";
import { StorySceneRulesPage } from "@/pages/story-scene-rules-page";
import { StoryWorkspaceLayout } from "@/pages/story-workspace-layout";
import { setupUser } from "@/test/setup-user";

// These tests exercise drawer routing, not canvas rendering; skipping React Flow keeps them fast.
vi.mock("@/features/story-workspace/beat-canvas", () => ({
  BeatCanvas: () => <div data-testid="beat-canvas-stub" />,
}));

const meDocument = {
  class: ["user"],
  properties: { id: "user-1", email: "alex@example.com", displayName: "Alex" },
  links: [],
  actions: [],
};

const SID = "story-vr-1";
const SCENE = `${SID}_scene_1`;

function listener(id: string, beatId: string) {
  return {
    id,
    on: "beat.entered",
    when: { beatId },
    graph: { nodes: [{ id: `${id}_evt`, type: "event" }], edges: [] },
  };
}

const document_ = {
  formatVersion: 1,
  id: SID,
  title: "Routing story",
  version: "1.0.0",
  entry: { actId: `${SID}_act_1`, sceneId: SCENE, beatId: `${SID}_beat_1` },
  acts: [{ id: `${SID}_act_1`, title: "Act 1", order: 1 }],
  scenes: [
    {
      id: SCENE,
      name: "Harbor",
      title: "Harbor",
      entryBeatId: `${SID}_beat_1`,
      sceneRules: [
        listener("rule_first", `${SID}_beat_1`),
        listener("rule_dup", `${SID}_beat_1`),
      ],
    },
  ],
  beats: [
    { id: `${SID}_beat_1`, sceneId: SCENE, kind: "narration", title: "Opening", body: { text: "Hi" } },
    { id: `${SID}_beat_2`, sceneId: SCENE, kind: "narration", title: "Left door", body: { text: "L" } },
    { id: `${SID}_beat_3`, sceneId: SCENE, kind: "narration", title: "Right door", body: { text: "R" } },
  ],
  edges: {
    actScene: [{ id: `${SID}_ea`, fromActId: `${SID}_act_1`, toSceneId: SCENE }],
    sceneBeat: [],
    beat: [
      { id: "edge_left", fromBeatId: `${SID}_beat_1`, toBeatId: `${SID}_beat_2` },
      { id: "edge_right", fromBeatId: `${SID}_beat_1`, toBeatId: `${SID}_beat_3` },
    ],
  },
  libraries: {
    characters: [],
    attributes: [],
    objects: [],
    plotElements: [],
    locations: [],
    flags: [],
    assets: [],
    sets: [],
  },
  randomEncounterAllowances: [],
};

const overlapWarning = {
  code: "AMBIGUOUS_GATE_OVERLAP",
  message: "Gates on Opening overlap; both paths can match.",
  beatId: `${SID}_beat_1`,
  sceneId: SCENE,
  edgeId: "edge_right",
};

const duplicateRuleWarning = {
  code: "DUPLICATE_LISTENER_ID",
  message: "Listener id rule_dup is used more than once in this scene.",
  sceneId: SCENE,
  path: `scenes/${SCENE}/sceneRules/rule_dup`,
};

describe("validation drawer routing from the beat workspace", () => {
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
                storyId: SID,
                errors: [],
                warnings: [overlapWarning, duplicateRuleWarning],
              },
              links: [],
              actions: [],
            }),
          });
        }
        if (url.includes(`/api/stories/${SID}`)) {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              class: ["story"],
              properties: {
                id: SID,
                title: "Routing story",
                version: "1.0.0",
                document: document_,
              },
              links: [{ rel: ["validation"], href: `/api/stories/${SID}/validation` }],
              actions: [{ name: "updateStory", method: "PUT", href: `/api/stories/${SID}` }],
            }),
          });
        }
        return Promise.resolve({ ok: false, status: 404 });
      }),
    );
    Object.defineProperty(window, "innerWidth", { writable: true, configurable: true, value: 1280 });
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

  function renderAt(path: string) {
    const router = createMemoryRouter(
      [
        {
          path: "/stories/:storyId",
          element: <StoryWorkspaceLayout />,
          children: [
            { path: "scenes/:sceneId/beats", element: <StoryBeatWorkspacePage /> },
            { path: "scenes/:sceneId/scene-rules", element: <StorySceneRulesPage /> },
          ],
        },
      ],
      { initialEntries: [path] },
    );
    render(<RouterProvider router={router} />);
    return router;
  }

  it("opens Connection Edit for the overlapping path when an overlap warning is activated", async () => {
    const user = setupUser();
    renderAt(`/stories/${SID}/scenes/${SCENE}/beats`);

    await user.click(
      await screen.findByRole("button", { name: /warning — gates on opening overlap/i }),
    );

    expect(await screen.findByRole("heading", { name: /edit connection/i })).toBeInTheDocument();
  });

  it("opens Scene rules with the duplicate listener selected from a scene-rule warning", async () => {
    const user = setupUser();
    const router = renderAt(`/stories/${SID}/scenes/${SCENE}/beats`);

    await user.click(
      await screen.findByRole("button", { name: /warning — listener id rule_dup is used more than once/i }),
    );

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        `/stories/${SID}/scenes/${SCENE}/scene-rules`,
      );
    });
    const second = await screen.findByRole("button", { name: /^select listener 2:/i });
    expect(second).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("button", { name: /^select listener 1:/i })).not.toHaveAttribute(
      "aria-current",
    );
  });
});
