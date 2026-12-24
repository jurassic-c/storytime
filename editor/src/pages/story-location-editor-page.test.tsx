import { render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as authContext from "@/auth/auth-context";
import { StoryLocationEditorPage } from "@/pages/story-location-editor-page";
import { StorySetEditorPage } from "@/pages/story-set-editor-page";
import { StoryWorkspaceLayout } from "@/pages/story-workspace-layout";
import {
  createLocationOnSet,
  createSetAndAttach,
} from "@/features/story-workspace/story-graph-mutations";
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
  ],
  beats: [
    {
      id: "story-ed-1_beat_1",
      sceneId: "story-ed-1_scene_1",
      kind: "narration",
      title: "Entry beat",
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

function documentWithLocation() {
  const sceneId = workspaceDocument.entry.sceneId;
  const withSet = createSetAndAttach(
    workspaceDocument as Parameters<typeof createSetAndAttach>[0],
    sceneId,
    { name: "Harbor pier", id: "harbor_pier" },
  );
  return createLocationOnSet(withSet, "harbor_pier", {
    name: "Pier rail",
    id: "pier_rail",
  });
}

function storyResource(document = documentWithLocation()) {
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

function setupFetch(document = documentWithLocation()) {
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

function workspaceRouter(initialEntry: string) {
  return createMemoryRouter(
    [
      {
        path: "/stories/:storyId",
        element: <StoryWorkspaceLayout />,
        children: [
          {
            path: "scenes/:sceneId/sets/:setId",
            element: <StorySetEditorPage />,
          },
          {
            path: "scenes/:sceneId/sets/:setId/locations/:locationId",
            element: <StoryLocationEditorPage />,
          },
        ],
      },
    ],
    { initialEntries: [initialEntry] },
  );
}

describe("StoryLocationEditorPage", () => {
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

  it("renders location identity and back link to set by default", async () => {
    render(
      <RouterProvider
        router={workspaceRouter(
          "/stories/story-ed-1/scenes/story-ed-1_scene_1/sets/harbor_pier/locations/pier_rail",
        )}
      />,
    );

    await screen.findByRole("region", { name: /location editor/i });
    expect(screen.getByRole("heading", { level: 2, name: /pier rail/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /back to set/i })).toHaveAttribute(
      "href",
      "/stories/story-ed-1/scenes/story-ed-1_scene_1/sets/harbor_pier",
    );
    expect(screen.getByLabelText(/^id/i)).not.toHaveAttribute("readonly");
  });

  it("shows alert when location id is missing from the set", async () => {
    render(
      <RouterProvider
        router={workspaceRouter(
          "/stories/story-ed-1/scenes/story-ed-1_scene_1/sets/harbor_pier/locations/missing",
        )}
      />,
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/this location is not on the set/i);
  });
});