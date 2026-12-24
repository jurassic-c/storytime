import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { createTestMinimalStoryDocument } from "../story-document-types.js";
import {
  addBeat,
  addInScenePath,
  addScene,
  setBeatTitle,
  setChoicePromptText,
} from "../story-graph-mutations.js";
import { ChoiceOptionInspector } from "./choice-option.js";
import { setupUser } from "@/test/setup-user";

describe("choice-option inspector", () => {
  it("shows option label and Go to target for in-scene paths", () => {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    let doc = addBeat(base, sceneId, "choice", {
      beatId: "choice-1",
      createId: () => "choice-1",
    });
    doc = addBeat(doc, sceneId, "narration", {
      beatId: "target-a",
      title: "Outcome A",
      createId: () => "target-a",
    });
    doc = addInScenePath(doc, "choice-1", "target-a", {
      edgeId: "path-a",
      label: "A",
      kind: "choice",
      createId: () => "path-a",
    });

    render(
      <ChoiceOptionInspector
        document={doc}
        beatId="choice-1"
        onChoicePromptChange={() => {}}
        onPathLabelChange={() => {}}
        onPathTargetChange={() => {}}
        onAddOption={() => {}}
      />,
    );

    expect(screen.getByLabelText(/option label/i)).toHaveValue("A");
    expect(screen.getByLabelText(/goes to/i)).toBeInTheDocument();
    expect(screen.queryByText(/\bedge\b/i)).toBeNull();
  });

  it("shows Choice prompt field and forwards edits", () => {
    const onChoicePromptChange = vi.fn();
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    let doc = addBeat(base, sceneId, "choice", {
      beatId: "choice-1",
      createId: () => "choice-1",
    });
    doc = setChoicePromptText(doc, "choice-1", "Which way?");

    render(
      <ChoiceOptionInspector
        document={doc}
        beatId="choice-1"
        onTitleChange={() => {}}
        onChoicePromptChange={onChoicePromptChange}
        onPathLabelChange={() => {}}
        onPathTargetChange={() => {}}
        onAddOption={() => {}}
      />,
    );

    expect(screen.getByLabelText(/choice prompt/i)).toHaveValue("Which way?");
    fireEvent.change(screen.getByLabelText(/choice prompt/i), {
      target: { value: "Pick a path." },
    });
    expect(onChoicePromptChange).toHaveBeenCalledWith("choice-1", "Pick a path.");
  });


  it("calls onAddOption when Add option is clicked", async () => {
    const user = setupUser();
    const onAddOption = vi.fn();
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    const doc = addBeat(base, sceneId, "choice", {
      beatId: "choice-1",
      createId: () => "choice-1",
    });

    render(
      <ChoiceOptionInspector
        document={doc}
        beatId="choice-1"
        onChoicePromptChange={() => {}}
        onPathLabelChange={() => {}}
        onPathTargetChange={() => {}}
        onAddOption={onAddOption}
      />,
    );

    await user.click(screen.getByRole("button", { name: /add option/i }));
    expect(onAddOption).toHaveBeenCalled();
  });

  it("lists other scenes entry beats under Goes to for cross-scene options", () => {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    let doc = addScene(base, {
      sceneId: "scene-2",
      beatId: "entry-scene-2",
      title: "Scene 2",
      createId: () => "scene-2",
    });
    doc = addScene(doc, {
      sceneId: "scene-3",
      beatId: "entry-scene-3",
      title: "Scene 3",
      createId: () => "scene-3",
    });
    doc = setBeatTitle(doc, "entry-scene-2", "Alley arrival");
    doc = setBeatTitle(doc, "entry-scene-3", "Harbor arrival");
    doc = addBeat(doc, sceneId, "choice", {
      beatId: "choice-1",
      createId: () => "choice-1",
    });
    doc = addInScenePath(doc, "choice-1", undefined, {
      edgeId: "path-a",
      label: "A",
      kind: "choice",
      createId: () => "path-a",
    });

    render(
      <ChoiceOptionInspector
        document={doc}
        beatId="choice-1"
        onChoicePromptChange={() => {}}
        onPathLabelChange={() => {}}
        onPathTargetChange={() => {}}
        onAddOption={() => {}}
      />,
    );

    const goesTo = screen.getByLabelText(/goes to/i);
    expect(goesTo).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: /alley arrival — scene 2 entry/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: /harbor arrival — scene 3 entry/i }),
    ).toBeInTheDocument();
  });
});