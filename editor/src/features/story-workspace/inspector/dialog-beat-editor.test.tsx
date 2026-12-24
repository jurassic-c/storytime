import {
  createCompleteLiveSetBeatsMigrationStamp,
  parseDialogBeatBody,
} from "@storytime/schema";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import { setupUser } from "@/test/setup-user";

import type { StoryGraphDocument } from "../story-document-types.js";
import { createTestMinimalStoryDocument } from "../story-document-types.js";
import {
  addBeat,
  addDialogLineNode,
  updateDialogLineText,
} from "../story-graph-mutations.js";
import { DialogBeatEditor } from "./dialog-beat-editor.js";

function dialogLineIds(document: StoryGraphDocument, beatId: string): string[] {
  const beat = document.beats.find((item) => item.id === beatId);
  const body = beat ? parseDialogBeatBody(beat) : null;
  return (body?.nodes ?? [])
    .filter((node) => node.kind === "line")
    .map((node) => node.id);
}

function convertedDialogDocument(
  lines: Array<{ id: string; text: string }>,
  beatId = "dlg1",
) {
  const sceneId = "story-1_scene_1";
  let document = createTestMinimalStoryDocument();
  document = {
    ...document,
    authoringMeta: {
      liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
        "2026-01-01T00:00:00.000Z",
      ),
    },
  };
  document = addBeat(document, sceneId, "dialog", {
    beatId,
    createId: () => beatId,
  });
  for (const line of lines) {
    document = addDialogLineNode(document, beatId, { createId: () => line.id });
    document = updateDialogLineText(document, beatId, line.id, line.text);
  }
  return { document, beatId, lineIds: lines.map((line) => line.id) };
}

function StatefulDialogBeatEditor({
  initialDocument,
  beatId,
  onDocumentChange,
}: {
  initialDocument: StoryGraphDocument;
  beatId: string;
  onDocumentChange?: (next: StoryGraphDocument) => void;
}) {
  const [document, setDocument] = useState(initialDocument);
  return (
    <DialogBeatEditor
      document={document}
      beatId={beatId}
      onDocumentChange={(next) => {
        setDocument(next);
        onDocumentChange?.(next);
      }}
    />
  );
}

describe("DialogBeatEditor", () => {
  it("shows conversation empty copy when there are no dialog lines", () => {
    const sceneId = "story-1_scene_1";
    let document = createTestMinimalStoryDocument();
    document = {
      ...document,
      authoringMeta: {
        liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
          "2026-01-01T00:00:00.000Z",
        ),
      },
    };
    document = addBeat(document, sceneId, "dialog", {
      beatId: "dlg-empty",
      createId: () => "dlg-empty",
    });

    render(
      <DialogBeatEditor
        document={document}
        beatId="dlg-empty"
        onDocumentChange={() => {}}
      />,
    );

    const emptyState = screen.getByText(/no lines yet/i).closest("p");
    expect(emptyState).not.toBeNull();
    expect(emptyState).toHaveTextContent(/dialog line/i);
    expect(emptyState).toHaveTextContent(/player choice/i);
  });

  it("focuses the targeted line textarea when validation focus token is set", () => {
    const { document, beatId, lineIds } = convertedDialogDocument([
      { id: "ln1", text: "One" },
      { id: "ln2", text: "Two" },
    ]);

    const { rerender } = render(
      <DialogBeatEditor
        document={document}
        beatId={beatId}
        onDocumentChange={() => {}}
      />,
    );

    rerender(
      <DialogBeatEditor
        document={document}
        beatId={beatId}
        onDocumentChange={() => {}}
        focusDialogNodeId={lineIds[1]}
        focusToken={1}
      />,
    );

    expect(screen.getByLabelText(/dialog line 2 text/i)).toHaveFocus();
  });

  it("selects another line card when clicked after a validation focus", async () => {
    const user = setupUser();
    const { document, beatId, lineIds } = convertedDialogDocument([
      { id: "ln1", text: "One" },
      { id: "ln2", text: "Two" },
    ]);

    const { rerender } = render(
      <DialogBeatEditor
        document={document}
        beatId={beatId}
        onDocumentChange={() => {}}
        focusDialogNodeId={lineIds[1]}
        focusToken={2}
      />,
    );

    expect(screen.getByLabelText(/dialog line 2 text/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^1 dialog line/i }));

    expect(screen.getByLabelText(/dialog line 1 text/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/dialog line 2 text/i)).toBeNull();

    rerender(
      <DialogBeatEditor
        document={document}
        beatId={beatId}
        onDocumentChange={() => {}}
        focusDialogNodeId={lineIds[1]}
        focusToken={2}
      />,
    );
    expect(screen.getByLabelText(/dialog line 1 text/i)).toBeInTheDocument();
  });

  it("reorders a line with Move up and announces the new position", async () => {
    const user = setupUser();
    const { document, beatId } = convertedDialogDocument([
      { id: "ln1", text: "Alpha" },
      { id: "ln2", text: "Bravo" },
    ]);
    let latest = document;

    render(
      <StatefulDialogBeatEditor
        initialDocument={document}
        beatId={beatId}
        onDocumentChange={(next) => {
          latest = next;
        }}
      />,
    );

    await user.click(screen.getByRole("button", { name: /^move line 2 up$/i }));

    expect(dialogLineIds(latest, beatId)).toEqual(["ln2", "ln1"]);
    expect(screen.getByText("Dialog line moved to position 1")).toBeInTheDocument();
  });

  it("disables Move up on the first line and Move down on the last line", () => {
    const { document, beatId } = convertedDialogDocument([
      { id: "ln1", text: "Alpha" },
      { id: "ln2", text: "Bravo" },
      { id: "ln3", text: "Charlie" },
    ]);

    render(
      <DialogBeatEditor
        document={document}
        beatId={beatId}
        onDocumentChange={() => {}}
      />,
    );

    expect(screen.getByRole("button", { name: /^move line 1 up$/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /^move line 3 down$/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /^move line 2 up$/i })).toBeEnabled();
    expect(screen.getByRole("button", { name: /^move line 2 down$/i })).toBeEnabled();
  });

  it("reorders dialog lines when a drag handle is dropped on another row", () => {
    const { document, beatId } = convertedDialogDocument([
      { id: "ln1", text: "Alpha" },
      { id: "ln2", text: "Bravo" },
    ]);
    let latest = document;

    render(
      <StatefulDialogBeatEditor
        initialDocument={document}
        beatId={beatId}
        onDocumentChange={(next) => {
          latest = next;
        }}
      />,
    );

    const dragHandle = screen.getByRole("button", { name: /^reorder dialog line 1$/i });
    const secondRow = screen.getByRole("button", { name: /^move line 2 up$/i }).closest("li");
    expect(secondRow).not.toBeNull();

    fireEvent.dragStart(dragHandle);
    fireEvent.drop(secondRow!);

    expect(dialogLineIds(latest, beatId)).toEqual(["ln2", "ln1"]);
    expect(screen.getByText("Dialog line moved to position 2")).toBeInTheDocument();
  });

  it("removes a line and expands the previous line when the removed line was expanded", async () => {
    const user = setupUser();
    const { document, beatId } = convertedDialogDocument([
      { id: "ln1", text: "Alpha" },
      { id: "ln2", text: "Bravo" },
      { id: "ln3", text: "Charlie" },
    ]);
    let latest = document;

    render(
      <StatefulDialogBeatEditor
        initialDocument={document}
        beatId={beatId}
        onDocumentChange={(next) => {
          latest = next;
        }}
      />,
    );

    await user.click(screen.getByRole("button", { name: /^2 dialog line/i }));
    expect(screen.getByLabelText(/dialog line 2 text/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^remove dialog line 2$/i }));

    expect(dialogLineIds(latest, beatId)).toEqual(["ln1", "ln3"]);
    expect(screen.getByLabelText(/dialog line 1 text/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/dialog line 2 text/i)).toBeNull();
  });
});