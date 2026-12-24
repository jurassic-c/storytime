import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { createTestMinimalStoryDocument } from "../story-document-types.js";
import {
  attachSetToScene,
  createSetAndAttach,
  detachSetFromScene,
  setSceneActiveSet,
} from "../story-graph-mutations.js";
import { SceneSetsPanel } from "./scene-sets-panel.js";

function beatGraphPath(storyId: string, sceneId: string) {
  return `/stories/${storyId}/scenes/${sceneId}/beats`;
}

function renderPanel(
  ui: ReactElement,
  initialEntry = "/stories/story_sets_ui/scenes/story_sets_ui_scene_1/beats",
) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/stories/:storyId/scenes/:sceneId/beats" element={ui} />
        <Route
          path="/stories/:storyId/scenes/:sceneId/sets/:setId"
          element={<div data-testid="set-editor-route" />}
        />
      </Routes>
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
  };
}

describe("SceneSetsPanel", () => {
  it("shows empty copy and disables attach when library is empty", () => {
    const document = createTestMinimalStoryDocument("story_sets_ui");
    renderPanel(
      <SceneSetsPanel
        document={document}
        sceneId={document.entry.sceneId}
        onDocumentChange={() => {}}
      />,
      beatGraphPath(document.id, document.entry.sceneId),
    );

    expect(screen.getByText(/no sets on this scene yet/i)).toBeInTheDocument();
    const attach = screen.getByRole("button", { name: /attach existing set/i });
    expect(attach).toBeDisabled();
    expect(attach).toHaveAttribute("title", "No other sets in this story yet");
  });

  it("creates a set and shows active badge", async () => {
    const user = userEvent.setup();
    const document = createTestMinimalStoryDocument("story_sets_create");
    const onDocumentChange = vi.fn();

    renderPanel(
      <SceneSetsPanel
        document={document}
        sceneId={document.entry.sceneId}
        storyId={document.id}
        onDocumentChange={onDocumentChange}
      />,
      beatGraphPath(document.id, document.entry.sceneId),
    );

    await user.click(screen.getByRole("button", { name: /^create set$/i }));
    await user.type(screen.getByLabelText(/^name$/i), "Harbor pier");
    const confirmButtons = screen.getAllByRole("button", { name: /^create set$/i });
    await user.click(confirmButtons[confirmButtons.length - 1]!);

    expect(onDocumentChange).toHaveBeenCalled();
    const next = onDocumentChange.mock.calls[0]![0] as typeof document;
    expect(next.libraries.sets).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: "harbor_pier" })]),
    );
    await waitFor(() => {
      expect(screen.getByTestId("set-editor-route")).toBeInTheDocument();
    });
  });

  it("navigates to set editor when Edit is clicked", async () => {
    const user = userEvent.setup();
    const base = createTestMinimalStoryDocument("story_sets_edit_nav");
    const sceneId = base.entry.sceneId;
    const document = createSetAndAttach(base, sceneId, {
      name: "Harbor pier",
      id: "harbor_pier",
    });

    renderPanel(
      <SceneSetsPanel
        document={document}
        sceneId={sceneId}
        storyId={base.id}
        onDocumentChange={() => {}}
      />,
      beatGraphPath(base.id, sceneId),
    );

    await user.click(screen.getByRole("button", { name: /^edit$/i }));
    await waitFor(() => {
      expect(screen.getByTestId("set-editor-route")).toBeInTheDocument();
    });
  });

  it("opens attach dialog when library is non-empty", async () => {
    const user = userEvent.setup();
    const base = createTestMinimalStoryDocument("story_sets_attach");
    const document = createSetAndAttach(base, base.entry.sceneId, {
      name: "Harbor pier",
      id: "harbor_pier",
    });

    renderPanel(
      <SceneSetsPanel
        document={document}
        sceneId={base.entry.sceneId}
        onDocumentChange={() => {}}
      />,
      beatGraphPath(base.id, base.entry.sceneId),
    );

    const attach = screen.getByRole("button", { name: /attach existing set/i });
    expect(attach).toBeEnabled();
    await user.click(attach);
    expect(
      screen.getByRole("dialog", { name: /attach set to this scene/i }),
    ).toBeInTheDocument();
  });

  it("attaches a library set through the dialog", async () => {
    const user = userEvent.setup();
    const base = withSecondScene(createTestMinimalStoryDocument("story_sets_attach_flow"));
    const scene2Id = `${base.id}_scene_2`;
    const document = createSetAndAttach(base, base.entry.sceneId, {
      name: "Harbor pier",
      id: "harbor_pier",
    });
    const onDocumentChange = vi.fn();

    renderPanel(
      <SceneSetsPanel
        document={document}
        sceneId={scene2Id}
        onDocumentChange={onDocumentChange}
      />,
      beatGraphPath(base.id, scene2Id),
    );

    await user.click(screen.getByRole("button", { name: /attach existing set/i }));
    const dialog = screen.getByRole("dialog", { name: /attach set to this scene/i });
    const dialogView = within(dialog);
    await user.click(dialogView.getAllByRole("option")[0]!);
    await user.click(dialogView.getByRole("button", { name: /^attach set$/i }));

    expect(onDocumentChange).toHaveBeenCalled();
    const next = onDocumentChange.mock.calls[0]![0] as typeof document;
    expect(attachSetToScene(document, scene2Id, "harbor_pier")).toEqual(next);
    expect(next.scenes.find((scene) => scene.id === scene2Id)?.attachedSetIds).toEqual([
      "harbor_pier",
    ]);
  });

  it("keeps Active badge under the set name so it does not share a wrapping action row", () => {
    const base = createTestMinimalStoryDocument("story_sets_active_layout");
    const sceneId = base.entry.sceneId;
    const story = createSetAndAttach(base, sceneId, {
      name: "Diner Entry",
      id: "diner_entry",
    });

    renderPanel(
      <SceneSetsPanel
        document={story}
        sceneId={sceneId}
        onDocumentChange={() => {}}
      />,
      beatGraphPath(base.id, sceneId),
    );

    const radio = screen.getByRole("radio", { name: /active set: diner entry/i });
    const label = globalThis.document.querySelector(`label[for="${radio.id}"]`);
    expect(label).not.toBeNull();
    expect(within(label as HTMLElement).getByText(/^active$/i)).toBeInTheDocument();
    expect(within(label as HTMLElement).getByText("Diner Entry")).toBeInTheDocument();
    expect(within(label as HTMLElement).queryByRole("button")).toBeNull();
  });

  it("changes active set via radio controls", async () => {
    const user = userEvent.setup();
    const base = createTestMinimalStoryDocument("story_sets_active");
    const sceneId = base.entry.sceneId;
    const document = createSetAndAttach(
      createSetAndAttach(base, sceneId, { name: "Harbor pier", id: "harbor_pier" }),
      sceneId,
      { name: "Foggy warehouse", id: "foggy_warehouse" },
    );
    const onDocumentChange = vi.fn();
    const path = beatGraphPath(base.id, sceneId);
    const { rerender } = renderPanel(
      <SceneSetsPanel
        document={document}
        sceneId={sceneId}
        onDocumentChange={onDocumentChange}
      />,
      path,
    );

    expect(screen.getByRole("group", { name: /active set for this scene/i })).toBeInTheDocument();
    const secondRadio = screen.getByRole("radio", {
      name: /make foggy warehouse active/i,
    });
    await user.click(secondRadio);

    expect(onDocumentChange).toHaveBeenCalled();
    const next = onDocumentChange.mock.calls[0]![0] as typeof document;
    expect(setSceneActiveSet(document, sceneId, "foggy_warehouse")).toEqual(next);
    rerender(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route
            path="/stories/:storyId/scenes/:sceneId/beats"
            element={
              <SceneSetsPanel
                document={next}
                sceneId={sceneId}
                onDocumentChange={onDocumentChange}
              />
            }
          />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByRole("radio", { name: /active set: foggy warehouse/i })).toBeChecked();
  });

  it("detaches immediately when multiple sets remain", async () => {
    const user = userEvent.setup();
    const base = createTestMinimalStoryDocument("story_sets_detach_multi");
    const sceneId = base.entry.sceneId;
    const document = createSetAndAttach(
      createSetAndAttach(base, sceneId, { name: "Harbor pier", id: "harbor_pier" }),
      sceneId,
      { name: "Foggy warehouse", id: "foggy_warehouse" },
    );
    const onDocumentChange = vi.fn();

    renderPanel(
      <SceneSetsPanel
        document={document}
        sceneId={sceneId}
        onDocumentChange={onDocumentChange}
      />,
      beatGraphPath(base.id, sceneId),
    );

    await user.click(
      screen.getByRole("button", { name: /detach foggy warehouse from this scene/i }),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    expect(onDocumentChange).toHaveBeenCalled();
    const next = onDocumentChange.mock.calls[0]![0] as typeof document;
    expect(detachSetFromScene(document, sceneId, "foggy_warehouse")).toEqual(next);
  });

  it("confirms detach when removing the last attachment", async () => {
    const user = userEvent.setup();
    const base = createTestMinimalStoryDocument("story_sets_detach_last");
    const sceneId = base.entry.sceneId;
    const document = createSetAndAttach(base, sceneId, {
      name: "Harbor pier",
      id: "harbor_pier",
    });
    const onDocumentChange = vi.fn();

    renderPanel(
      <SceneSetsPanel
        document={document}
        sceneId={sceneId}
        onDocumentChange={onDocumentChange}
      />,
      beatGraphPath(base.id, sceneId),
    );

    await user.click(
      screen.getByRole("button", { name: /detach harbor pier from this scene/i }),
    );
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent(/this scene will have no sets until you attach one/i);

    await user.click(within(dialog).getByRole("button", { name: /^detach$/i }));
    expect(onDocumentChange).toHaveBeenCalled();
    const next = onDocumentChange.mock.calls[0]![0] as typeof document;
    expect(detachSetFromScene(document, sceneId, "harbor_pier")).toEqual(next);
  });
});