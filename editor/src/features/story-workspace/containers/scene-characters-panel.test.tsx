import type { ComponentProps } from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import { setupUser } from "@/test/setup-user";
import {
  createMemoryRouter,
  MemoryRouter,
  RouterProvider,
  type RouteObject,
} from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { createTestMinimalStoryDocument } from "../story-document-types.js";
import {
  attachCharacterToScene,
  createCharacterAndAttach,
  createLocationOnSet,
  createSetAndAttach,
  isCharacterPresentOnSetAtPlayStart,
  setCharacterSetPlayStartLocation,
  setCharacterSetPlayStartPresence,
  setSceneActiveSet,
} from "../story-graph-mutations.js";
import { SceneCharactersPanel } from "./scene-characters-panel.js";

type PanelProps = ComponentProps<typeof SceneCharactersPanel>;

function renderPanel(props: PanelProps) {
  return render(
    <MemoryRouter>
      <SceneCharactersPanel {...props} />
    </MemoryRouter>,
  );
}

function withSecondScene(document: ReturnType<typeof createTestMinimalStoryDocument>) {
  const scene2Id = `${document.id}_scene_2`;
  const beat2Id = `${scene2Id}_beat_1`;
  return {
    ...document,
    scenes: [
      ...document.scenes,
      {
        id: scene2Id,
        name: "Scene 2",
        title: "Scene 2",
        entryBeatId: beat2Id,
        attachedSetIds: [],
        identity: { idOverride: false },
      },
    ],
    beats: [
      ...document.beats,
      {
        id: beat2Id,
        sceneId: scene2Id,
        kind: "narration" as const,
        name: "Scene 2 entry",
        title: "Scene 2 entry",
        body: { text: "" },
        identity: { idOverride: false },
      },
    ],
    edges: {
      ...document.edges,
      sceneBeat: [
        ...document.edges.sceneBeat,
        {
          id: `${document.id}_edge_${scene2Id}_beat`,
          fromSceneId: scene2Id,
          toBeatId: beat2Id,
        },
      ],
    },
  };
}

describe("SceneCharactersPanel", () => {
  const base = createTestMinimalStoryDocument("story-char-panel");
  const sceneId = base.entry.sceneId;

  it("shows empty state and disables attach when library is empty", () => {
    renderPanel({
      document: base,
      sceneId,
      onDocumentChange: () => {},
    });

    expect(screen.getByText(/no characters on this scene yet/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^attach existing character$/i })).toBeDisabled();
  });

  it("shows beat-editor helper copy when surface is beat-editor", () => {
    renderPanel({
      document: base,
      sceneId,
      surface: "beat-editor",
      onDocumentChange: () => {},
    });

    expect(screen.getByText(/same cast as this scene/i)).toBeInTheDocument();
    expect(screen.getByText(/not only this beat/i)).toBeInTheDocument();
    expect(screen.getByText(/scene entry/i)).toBeInTheDocument();
  });

  it("creates character and navigates to character editor when storyId is set", async () => {
    const user = setupUser();
    let document = base;
    const onDocumentChange = vi.fn((next) => {
      document = next;
    });

    const routes: RouteObject[] = [
      {
        path: "/stories/:storyId/scenes/:sceneId",
        element: (
          <SceneCharactersPanel
            document={document}
            sceneId={sceneId}
            storyId="story-char-panel"
            onDocumentChange={onDocumentChange}
          />
        ),
      },
      {
        path: "/stories/:storyId/scenes/:sceneId/characters/:characterId",
        element: <div>Character editor</div>,
      },
    ];
    const router = createMemoryRouter(routes, {
      initialEntries: [`/stories/story-char-panel/scenes/${sceneId}`],
    });
    render(<RouterProvider router={router} />);

    await user.click(screen.getByRole("button", { name: /^create character$/i }));
    const dialog = screen.getByRole("dialog", { name: /^create character$/i });
    await user.type(within(dialog).getByLabelText(/^name$/i), "Alice");
    await user.click(within(dialog).getByRole("button", { name: /^create character$/i }));

    expect(onDocumentChange).toHaveBeenCalledTimes(1);
    const next = onDocumentChange.mock.calls[0]![0] as typeof base;
    expect(next.libraries.characters?.[0]).toMatchObject({ id: "alice", name: "Alice" });
    expect(next.scenes.find((scene) => scene.id === sceneId)?.attachedCharacterIds).toEqual([
      "alice",
    ]);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        `/stories/story-char-panel/scenes/${sceneId}/characters/alice`,
      );
    });
    expect(router.state.location.state).toMatchObject({ focusCharacterName: true });
  });

  it("creates character without navigation when storyId is omitted", async () => {
    const user = setupUser();
    const onDocumentChange = vi.fn();

    render(
      <MemoryRouter>
        <SceneCharactersPanel
          document={base}
          sceneId={sceneId}
          onDocumentChange={onDocumentChange}
        />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: /^create character$/i }));
    const dialog = screen.getByRole("dialog", { name: /^create character$/i });
    await user.type(within(dialog).getByLabelText(/^name$/i), "Alice");
    await user.click(within(dialog).getByRole("button", { name: /^create character$/i }));

    expect(onDocumentChange).toHaveBeenCalledTimes(1);
  });

  it("enables attach when library is non-empty", () => {
    const withCharacter = createCharacterAndAttach(base, sceneId, {
      name: "Alice",
      id: "alice",
    });
    renderPanel({
      document: withCharacter,
      sceneId,
      onDocumentChange: () => {},
    });

    expect(screen.getByRole("button", { name: /^attach existing character$/i })).toBeEnabled();
    expect(screen.getByText("alice")).toBeInTheDocument();
  });

  it("shows orphan row with badge and disabled edit; detach removes row", async () => {
    const user = setupUser();
    const onDocumentChange = vi.fn();
    const withAlice = createCharacterAndAttach(base, sceneId, {
      name: "Alice",
      id: "alice",
    });
    const withOrphan = {
      ...withAlice,
      scenes: withAlice.scenes.map((scene) =>
        scene.id === sceneId
          ? { ...scene, attachedCharacterIds: ["alice", "missing_hero"] }
          : scene,
      ),
      libraries: {
        ...withAlice.libraries,
        characters: withAlice.libraries.characters,
      },
    };

    renderPanel({
      document: withOrphan,
      sceneId,
      onDocumentChange,
    });

    expect(screen.getByText(/missing from library/i)).toBeInTheDocument();
    expect(screen.getByText("missing_hero")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /edit unavailable — missing from library/i }),
    ).toBeDisabled();

    await user.click(
      screen.getByRole("button", {
        name: /detach unknown character missing_hero from this scene/i,
      }),
    );
    expect(onDocumentChange).toHaveBeenCalled();
    const next = onDocumentChange.mock.calls[0]![0] as typeof withOrphan;
    expect(next.scenes.find((scene) => scene.id === sceneId)?.attachedCharacterIds).toEqual([
      "alice",
    ]);
  });

  it("keeps resolved row edit disabled without storyId", () => {
    const withAlice = createCharacterAndAttach(base, sceneId, {
      name: "Alice",
      id: "alice",
    });
    renderPanel({
      document: withAlice,
      sceneId,
      onDocumentChange: () => {},
    });

    const edit = screen.getByRole("button", { name: /^edit alice$/i });
    expect(edit).toBeDisabled();
  });

  it("navigates to character editor from Edit with scene-graph returnTo", async () => {
    const user = setupUser();
    const withAlice = createCharacterAndAttach(base, sceneId, {
      name: "Alice",
      id: "alice",
    });
    const routes: RouteObject[] = [
      {
        path: "/stories/:storyId/scenes/:sceneId",
        element: (
          <SceneCharactersPanel
            document={withAlice}
            sceneId={sceneId}
            storyId="story-char-panel"
            onDocumentChange={() => {}}
          />
        ),
      },
      {
        path: "/stories/:storyId/scenes/:sceneId/characters/:characterId",
        element: <div>Character editor</div>,
      },
    ];
    const router = createMemoryRouter(routes, {
      initialEntries: [`/stories/story-char-panel/scenes/${sceneId}`],
    });
    render(<RouterProvider router={router} />);

    await user.click(screen.getByRole("button", { name: /^edit alice$/i }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        `/stories/story-char-panel/scenes/${sceneId}/characters/alice`,
      );
    });
    expect(router.state.location.state).toMatchObject({
      returnTo: { kind: "scene-graph" },
    });
  });

  it("passes beat returnTo when opened from beat editor surface", async () => {
    const user = setupUser();
    const withAlice = createCharacterAndAttach(base, sceneId, {
      name: "Alice",
      id: "alice",
    });
    const routes: RouteObject[] = [
      {
        path: "/stories/:storyId/scenes/:sceneId",
        element: (
          <SceneCharactersPanel
            document={withAlice}
            sceneId={sceneId}
            storyId="story-char-panel"
            beatId="beat-99"
            surface="beat-editor"
            onDocumentChange={() => {}}
          />
        ),
      },
      {
        path: "/stories/:storyId/scenes/:sceneId/characters/:characterId",
        element: <div>Character editor</div>,
      },
    ];
    const router = createMemoryRouter(routes, {
      initialEntries: [`/stories/story-char-panel/scenes/${sceneId}`],
    });
    render(<RouterProvider router={router} />);

    await user.click(screen.getByRole("button", { name: /^edit alice$/i }));
    await waitFor(() => {
      expect(router.state.location.pathname).toContain("/characters/alice");
    });
    expect(router.state.location.state).toMatchObject({
      returnTo: { kind: "beat", beatId: "beat-99" },
    });
  });

  it("keeps manual set context while placement emphasis id is set", async () => {
    const user = setupUser();
    let withSets = createSetAndAttach(
      createSetAndAttach(base, sceneId, {
        name: "Diner lobby",
        id: "diner_lobby",
      }),
      sceneId,
      { name: "Booth close-up", id: "booth_closeup" },
    );
    withSets = setSceneActiveSet(withSets, sceneId, "diner_lobby");
    const withAlice = createCharacterAndAttach(withSets, sceneId, {
      name: "Alice",
      id: "alice",
    });

    renderPanel({
      document: withAlice,
      sceneId,
      placementEmphasisActiveSetId: "diner_lobby",
      onDocumentChange: () => {},
    });

    const select = screen.getByLabelText(/^set context$/i) as HTMLSelectElement;
    expect(select.value).toBe("diner_lobby");

    await user.selectOptions(select, "booth_closeup");
    expect(select.value).toBe("booth_closeup");
  });

  it("disables location select with helper when character is not present", () => {
    const withSets = createSetAndAttach(
      createSetAndAttach(base, sceneId, {
        name: "Diner lobby",
        id: "diner_lobby",
      }),
      sceneId,
      { name: "Booth close-up", id: "booth_closeup" },
    );
    let withLocation = createLocationOnSet(withSets, "booth_closeup", {
      name: "Booth seat",
      id: "booth_seat",
    });
    withLocation = createCharacterAndAttach(withLocation, sceneId, {
      name: "Alice",
      id: "alice",
    });

    renderPanel({ document: withLocation, sceneId, onDocumentChange: () => {} });

    const locationSelect = screen.getByLabelText(/^location on this set$/i);
    expect(locationSelect).toBeDisabled();
    expect(screen.getByText(/to pick a location on this set/i)).toBeInTheDocument();
  });

  it("enables location pick when present and commits slot", async () => {
    const user = setupUser();
    let withSets = createSetAndAttach(
      createSetAndAttach(base, sceneId, {
        name: "Diner lobby",
        id: "diner_lobby",
      }),
      sceneId,
      { name: "Booth close-up", id: "booth_closeup" },
    );
    withSets = createLocationOnSet(withSets, "booth_closeup", {
      name: "Booth seat",
      id: "booth_seat",
    });
    withSets = createCharacterAndAttach(withSets, sceneId, {
      name: "Alice",
      id: "alice",
    });
    const onDocumentChange = vi.fn();

    const { rerender } = render(
      <MemoryRouter>
        <SceneCharactersPanel
          document={withSets}
          sceneId={sceneId}
          onDocumentChange={onDocumentChange}
        />
      </MemoryRouter>,
    );

    await user.selectOptions(screen.getByLabelText(/^set context$/i), "booth_closeup");
    await user.click(screen.getByRole("checkbox", { name: /^present on set$/i }));

    const afterPresent = onDocumentChange.mock.calls.at(-1)![0] as typeof withSets;
    rerender(
      <MemoryRouter>
        <SceneCharactersPanel
          document={afterPresent}
          sceneId={sceneId}
          onDocumentChange={onDocumentChange}
        />
      </MemoryRouter>,
    );

    const locationSelect = screen.getByLabelText(/^location on this set$/i);
    expect(locationSelect).not.toBeDisabled();
    await user.selectOptions(locationSelect, "booth_seat");

    expect(onDocumentChange).toHaveBeenCalled();
    const next = onDocumentChange.mock.calls.at(-1)![0] as typeof withSets;
    expect(
      setCharacterSetPlayStartLocation(next, sceneId, "alice", "booth_closeup", "booth_seat"),
    ).toEqual(next);
  });

  it("marks dangling slot issues on the location select", () => {
    let withSets = createSetAndAttach(base, sceneId, {
      name: "Booth close-up",
      id: "booth_closeup",
    });
    withSets = createCharacterAndAttach(withSets, sceneId, {
      name: "Alice",
      id: "alice",
    });
    const withSlot = setCharacterSetPlayStartLocation(
      setCharacterSetPlayStartPresence(withSets, sceneId, "alice", "booth_closeup", true),
      sceneId,
      "alice",
      "booth_closeup",
      "missing_spot",
    );

    renderPanel({
      document: withSlot,
      sceneId,
      storyId: "story-char-panel",
      validationWarnings: [
        {
          code: "DANGLING_LOCATION_ON_SET",
          message: "Dangling location",
          sceneId,
          characterId: "alice",
          setId: "booth_closeup",
          locationId: "missing_spot",
        },
      ],
      onDocumentChange: () => {},
    });

    const locationSelect = screen.getByLabelText(/^location on this set$/i);
    expect(locationSelect).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Dangling location")).toBeInTheDocument();
  });

  it("commits play-start presence for the selected set context", async () => {
    const user = setupUser();
    const withSets = createSetAndAttach(
      createSetAndAttach(base, sceneId, {
        name: "Diner lobby",
        id: "diner_lobby",
      }),
      sceneId,
      { name: "Booth close-up", id: "booth_closeup" },
    );
    const withAlice = createCharacterAndAttach(withSets, sceneId, {
      name: "Alice",
      id: "alice",
    });
    const onDocumentChange = vi.fn();

    renderPanel({
      document: withAlice,
      sceneId,
      onDocumentChange,
    });

    await user.selectOptions(screen.getByLabelText(/^set context$/i), "booth_closeup");
    await user.click(screen.getByRole("checkbox", { name: /^present on set$/i }));

    expect(onDocumentChange).toHaveBeenCalled();
    const next = onDocumentChange.mock.calls.at(-1)![0] as typeof withAlice;
    expect(
      isCharacterPresentOnSetAtPlayStart(next, sceneId, "alice", "booth_closeup"),
    ).toBe(true);
    expect(
      isCharacterPresentOnSetAtPlayStart(next, sceneId, "alice", "diner_lobby"),
    ).toBe(false);
  });

  it("attaches a library character from the attach dialog on another scene", async () => {
    const user = setupUser();
    const multiScene = withSecondScene(base);
    const scene2Id = `${base.id}_scene_2`;
    const document = createCharacterAndAttach(multiScene, sceneId, {
      name: "Alice",
      id: "alice",
    });
    const onDocumentChange = vi.fn();

    renderPanel({
      document,
      sceneId: scene2Id,
      onDocumentChange,
    });

    await user.click(screen.getByRole("button", { name: /^attach existing character$/i }));
    const dialog = screen.getByRole("dialog", { name: /attach character to this scene/i });
    await user.click(within(dialog).getAllByRole("option")[0]!);
    await user.click(within(dialog).getByRole("button", { name: /^attach character$/i }));

    expect(onDocumentChange).toHaveBeenCalled();
    const next = onDocumentChange.mock.calls[0]![0] as typeof document;
    expect(attachCharacterToScene(document, scene2Id, "alice")).toEqual(next);
  });
});