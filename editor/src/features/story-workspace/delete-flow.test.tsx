/** @vitest-environment jsdom */
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { setupUser } from "@/test/setup-user";

import { createTestMinimalStoryDocument } from "./story-document-types.js";
import { addScene } from "./story-graph-mutations.js";
import { SceneDeleteControl } from "./scene-delete-control.js";
import { buildOutlineRows } from "./outline-panel.js";

describe("delete confirm flow", () => {
  it("canceling the confirm dialog does not change the document", async () => {
    const user = setupUser();
    const base = createTestMinimalStoryDocument();
    const doc = addScene(base, {
      sceneId: "scene-2",
      beatId: "beat-2",
      createId: () => "scene-2",
    });
    const onDocumentChange = vi.fn();

    render(
      <SceneDeleteControl
        document={doc}
        sceneId="scene-2"
        onDocumentChange={onDocumentChange}
      />,
    );

    await user.click(screen.getByTestId("delete-scene"));
    expect(screen.getByTestId("delete-confirm-dialog")).toBeInTheDocument();
    await user.click(screen.getByTestId("delete-cancel"));
    expect(onDocumentChange).not.toHaveBeenCalled();
    expect(screen.queryByTestId("delete-confirm-dialog")).not.toBeInTheDocument();
    expect(document.querySelector(".fixed.inset-0.z-50")).toBeNull();
    await user.click(screen.getByTestId("delete-scene"));
    expect(screen.getByTestId("delete-confirm-dialog")).toBeInTheDocument();
  });

  it("confirming delete updates the workspace document and outline", async () => {
    const user = setupUser();
    const base = createTestMinimalStoryDocument();
    const doc = addScene(base, {
      sceneId: "scene-2",
      beatId: "beat-2",
      createId: () => "scene-2",
    });
    let current = doc;
    const onDocumentChange = vi.fn((next) => {
      current = next;
    });

    render(
      <SceneDeleteControl
        document={doc}
        sceneId="scene-2"
        onDocumentChange={onDocumentChange}
      />,
    );

    await user.click(screen.getByTestId("delete-scene"));
    await user.click(screen.getByTestId("delete-confirm"));
    expect(onDocumentChange).toHaveBeenCalledTimes(1);
    expect(current.scenes.some((scene) => scene.id === "scene-2")).toBe(false);
    expect(buildOutlineRows(current).some((row) => row.key === "scene-2")).toBe(
      false,
    );
  });
});