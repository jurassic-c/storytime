import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { createTestMinimalStoryDocument } from "./story-document-types.js";
import { addBeat, addScene } from "./story-graph-mutations.js";
import { buildOutlineRows, OutlinePanel } from "./outline-panel.js";
import { setupUser } from "@/test/setup-user";

describe("outline-panel", () => {
  it("lists act, scenes, and beats after adding scenes", () => {
    const doc = addScene(
      addScene(createTestMinimalStoryDocument(), {
        sceneId: "scene-2",
        beatId: "beat-2",
        title: "Scene 2",
        createId: () => "x",
      }),
      {
        sceneId: "scene-3",
        beatId: "beat-3",
        title: "Scene 3",
        createId: () => "x",
      },
    );
    const rows = buildOutlineRows(doc);
    expect(rows.filter((r) => r.kind === "scene").map((r) => r.label)).toEqual([
      "Scene entry",
      "Scene 2",
      "Scene 3",
    ]);
    expect(rows.some((r) => r.kind === "beat" && r.label.includes("Scene 2"))).toBe(
      true,
    );
  });

  it("selects a scene from the outline tree", async () => {
    const user = setupUser();
    const onSelect = vi.fn();
    const doc = addScene(createTestMinimalStoryDocument(), {
      sceneId: "scene-2",
      beatId: "beat-2",
      title: "Scene 2",
      createId: () => "x",
    });
    render(
      <OutlinePanel
        document={doc}
        selectedSceneId="story-1_scene_1"
        onSelectScene={onSelect}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Scene 2", exact: true }));
    expect(onSelect).toHaveBeenCalledWith("scene-2");
  });

  it("opens a beat from the outline trailing Open control on the correct row", async () => {
    const user = setupUser();
    const onOpenBeat = vi.fn();
    let doc = createTestMinimalStoryDocument();
    const sceneId = doc.entry.sceneId;
    doc = addBeat(doc, sceneId, "narration", {
      beatId: "beat-second",
      title: "Follow-up beat",
      createId: () => "x",
    });
    render(
      <OutlinePanel
        document={doc}
        selectedSceneId={sceneId}
        onOpenBeat={onOpenBeat}
      />,
    );
    const followUpRow = screen.getByRole("treeitem", { name: /follow-up beat/i });
    const openButton = within(followUpRow).getByRole("button", {
      name: /^open beat$/i,
    });
    expect(openButton).toHaveTextContent(/^open$/i);
    await user.click(openButton);
    expect(onOpenBeat).toHaveBeenCalledWith("beat-second", sceneId);
  });

  it("does not select a beat when trailing Open is clicked", async () => {
    const user = setupUser();
    const onSelectBeat = vi.fn();
    const onOpenBeat = vi.fn();
    const doc = createTestMinimalStoryDocument();
    const sceneId = doc.entry.sceneId;
    render(
      <OutlinePanel
        document={doc}
        selectedSceneId={sceneId}
        onSelectBeat={onSelectBeat}
        onOpenBeat={onOpenBeat}
      />,
    );
    const entryRow = screen.getByRole("treeitem", { name: /entry beat/i });
    await user.click(
      within(entryRow).getByRole("button", { name: /^open beat$/i }),
    );
    expect(onOpenBeat).toHaveBeenCalledWith(doc.entry.beatId, sceneId);
    expect(onSelectBeat).not.toHaveBeenCalled();
  });

  it("selects a beat on label click without opening the editor", async () => {
    const user = setupUser();
    const onSelectBeat = vi.fn();
    const onOpenBeat = vi.fn();
    const doc = createTestMinimalStoryDocument();
    render(
      <OutlinePanel
        document={doc}
        selectedSceneId={doc.entry.sceneId}
        onSelectBeat={onSelectBeat}
        onOpenBeat={onOpenBeat}
      />,
    );
    await user.click(screen.getByRole("button", { name: /entry beat/i }));
    expect(onSelectBeat).toHaveBeenCalledWith(doc.entry.beatId, doc.entry.sceneId);
    expect(onOpenBeat).not.toHaveBeenCalled();
  });

  it("opens a beat when the outline beat label is double-clicked", async () => {
    const user = setupUser();
    const onBeatLabelDoubleClick = vi.fn();
    const doc = createTestMinimalStoryDocument();
    render(
      <OutlinePanel
        document={doc}
        selectedSceneId={doc.entry.sceneId}
        onBeatLabelDoubleClick={onBeatLabelDoubleClick}
      />,
    );
    await user.dblClick(screen.getByRole("button", { name: /entry beat/i }));
    expect(onBeatLabelDoubleClick).toHaveBeenCalledWith(
      doc.entry.beatId,
      doc.entry.sceneId,
    );
  });

  it("invokes onSelectAct when an act row is activated", async () => {
    const user = setupUser();
    const onSelectAct = vi.fn();
    const doc = createTestMinimalStoryDocument();
    render(
      <OutlinePanel
        document={doc}
        selectedSceneId={doc.entry.sceneId}
        onSelectAct={onSelectAct}
      />,
    );
    const actButton = screen.getByRole("button", {
      name: /act 1, go to act \/ scene graph/i,
    });
    await user.click(actButton);
    expect(onSelectAct).toHaveBeenCalledWith(doc.acts[0]!.id);
  });

  it("marks the selected beat row with aria-current, not the scene row", () => {
    const doc = createTestMinimalStoryDocument();
    const sceneId = doc.entry.sceneId;
    const beatId = doc.entry.beatId;
    render(
      <OutlinePanel
        document={doc}
        selectedSceneId={sceneId}
        selectedBeatId={beatId}
        onOpenBeat={() => {}}
      />,
    );
    const sceneButton = screen.getByRole("button", { name: /scene entry/i });
    const beatButton = screen.getByRole("button", { name: /entry beat/i });
    expect(sceneButton).not.toHaveAttribute("aria-current");
    expect(beatButton).toHaveAttribute("aria-current", "true");
  });
});