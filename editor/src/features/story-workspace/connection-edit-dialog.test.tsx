import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createTestMinimalStoryDocument,
  type StoryGraphDocument,
} from "@/features/story-workspace/story-document-types";
import {
  addInScenePath,
  updateBeatPathConnection,
} from "@/features/story-workspace/story-graph-mutations";

import { ConnectionEditDialog } from "./connection-edit-dialog.js";

function narrationBeat(id: string, sceneId: string) {
  return {
    id,
    sceneId,
    kind: "narration" as const,
    title: id,
    body: { text: "" },
  };
}

/** Entry beat with two outgoing in-scene paths (a and b). */
function forkDocument(): { document: StoryGraphDocument; pathA: string; pathB: string } {
  const base = createTestMinimalStoryDocument();
  const sceneId = base.entry.sceneId;
  let document: StoryGraphDocument = {
    ...base,
    beats: [...base.beats, narrationBeat("target_a", sceneId), narrationBeat("target_b", sceneId)],
  };
  document = addInScenePath(document, base.entry.beatId, "target_a");
  document = addInScenePath(document, base.entry.beatId, "target_b");
  const pathA = document.edges.beat.find((path) => path.toBeatId === "target_a")!.id;
  const pathB = document.edges.beat.find((path) => path.toBeatId === "target_b")!.id;
  return { document, pathA, pathB };
}

function renderDialog(
  document: StoryGraphDocument,
  pathId: string,
  handlers: { onSave?: () => void; onOpenChange?: (open: boolean) => void } = {},
) {
  return render(
    <ConnectionEditDialog
      open
      document={document}
      pathId={pathId}
      onOpenChange={handlers.onOpenChange ?? (() => {})}
      onSave={handlers.onSave ?? (() => {})}
    />,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("ConnectionEditDialog", () => {
  it("disables gate rows when Else is enabled", async () => {
    const { document, pathA } = forkDocument();
    renderDialog(document, pathA);

    await userEvent.click(screen.getByRole("checkbox", { name: /else \/ fallback/i }));
    expect(
      screen.getByTestId("gate-condition-rows").querySelector("input[disabled]"),
    ).toBeTruthy();
  });

  it("saves an Else path with isElse true and no gates", async () => {
    const { document, pathA } = forkDocument();
    const withGate = updateBeatPathConnection(document, pathA, {
      gates: [{ op: "eq", source: "flag", key: "k", value: true }],
    });
    const onSave = vi.fn();
    renderDialog(withGate, pathA, { onSave });

    await userEvent.click(screen.getByRole("checkbox", { name: /else \/ fallback/i }));
    await userEvent.click(screen.getByRole("button", { name: /save connection/i }));

    expect(onSave).toHaveBeenCalledTimes(1);
    const [savedPathId, patch] = onSave.mock.calls[0]!;
    expect(savedPathId).toBe(pathA);
    expect(patch.isElse).toBe(true);
    expect(patch.gates).toBeUndefined();
  });

  it("calls onSave when Save connection is activated", async () => {
    const { document, pathA } = forkDocument();
    const onSave = vi.fn();
    renderDialog(document, pathA, { onSave });

    await userEvent.click(screen.getByRole("button", { name: /save connection/i }));
    expect(onSave).toHaveBeenCalledWith(pathA, expect.any(Object));
  });

  it("asks to discard when Cancel is used with unsaved changes", async () => {
    const { document, pathA } = forkDocument();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const onOpenChange = vi.fn();
    renderDialog(document, pathA, { onOpenChange });

    await userEvent.click(screen.getByRole("checkbox", { name: /else \/ fallback/i }));
    await userEvent.click(screen.getByRole("button", { name: /^cancel$/i }));

    expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/discard/i));
    expect(onOpenChange).not.toHaveBeenCalled();

    confirm.mockReturnValue(true);
    await userEvent.click(screen.getByRole("button", { name: /^cancel$/i }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("asks to discard on Escape with unsaved changes but closes silently when clean", async () => {
    const { document, pathA } = forkDocument();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const onOpenChange = vi.fn();
    renderDialog(document, pathA, { onOpenChange });

    await userEvent.keyboard("{Escape}");
    expect(confirm).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);

    onOpenChange.mockClear();
    await userEvent.click(screen.getByRole("checkbox", { name: /else \/ fallback/i }));
    await userEvent.keyboard("{Escape}");
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("resets the draft when the document changes while the dialog stays open", async () => {
    const { document, pathA } = forkDocument();
    const gated = updateBeatPathConnection(document, pathA, {
      gates: [{ op: "eq", source: "flag", key: "branch", value: true }],
    });
    const { rerender } = renderDialog(gated, pathA);

    expect(screen.getByTestId("gate-condition-rows")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("checkbox", { name: /else \/ fallback/i }));

    const editedElse = updateBeatPathConnection(gated, pathA, { isElse: true });
    rerender(
      <ConnectionEditDialog
        open
        document={editedElse}
        pathId={pathA}
        onOpenChange={() => {}}
        onSave={() => {}}
      />,
    );

    expect(screen.getByRole("checkbox", { name: /else \/ fallback/i })).toBeChecked();
    expect(
      screen.getByTestId("gate-condition-rows").querySelector("input[disabled]"),
    ).toBeTruthy();

    const gateOnly = updateBeatPathConnection(gated, pathA, {
      isElse: undefined,
      gates: [{ op: "eq", source: "flag", key: "branch", value: true }],
    });
    rerender(
      <ConnectionEditDialog
        open
        document={gateOnly}
        pathId={pathA}
        onOpenChange={() => {}}
        onSave={() => {}}
      />,
    );

    expect(screen.getByRole("checkbox", { name: /else \/ fallback/i })).not.toBeChecked();
    expect(
      screen.getByTestId("gate-condition-rows").querySelector("input[disabled]"),
    ).toBeNull();
  });

  it("shows a replace notice when another sibling path is already Else", async () => {
    const { document, pathA, pathB } = forkDocument();
    const withElse = updateBeatPathConnection(document, pathB, { isElse: true });
    renderDialog(withElse, pathA);

    expect(screen.queryByRole("status")).toBeNull();
    await userEvent.click(screen.getByRole("checkbox", { name: /else \/ fallback/i }));
    expect(screen.getByRole("status")).toHaveTextContent(/remove else from the other path/i);
  });
});
