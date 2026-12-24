import { render, screen, within } from "@testing-library/react";
import { act } from "react";
import { describe, expect, it, vi } from "vitest";

import { BeatCanvas, documentToBeatFlow } from "./beat-canvas.js";
import { ConnectionEditDialog } from "./connection-edit-dialog.js";
import { createTestMinimalStoryDocument } from "./story-document-types.js";
import { setBeatPathAnchors } from "./editor-layout.js";
import {
  addBeat,
  addInScenePath,
  addScene,
  setNarrationText,
  updateBeatPathTarget,
} from "./story-graph-mutations.js";
import { setupUser } from "@/test/setup-user";

function stubBeatCanvasPaneRect(rect: {
  left: number;
  top: number;
  width: number;
  height: number;
}) {
  const pane = document.querySelector('[data-testid="beat-canvas-pane"]');
  if (!pane) {
    return;
  }
  vi.spyOn(pane, "getBoundingClientRect").mockReturnValue({
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    right: rect.left + rect.width,
    bottom: rect.top + rect.height,
    x: rect.left,
    y: rect.top,
    toJSON: () => ({}),
  } as DOMRect);
}

describe("beat-canvas", () => {
  it("renders in-scene paths between beats", () => {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    const narrationId = base.entry.beatId;
    let doc = addBeat(base, sceneId, "choice", {
      beatId: "choice-1",
      createId: () => "choice-1",
    });
    doc = addInScenePath(doc, narrationId, "choice-1", {
      edgeId: "path-1",
      kind: "default",
      createId: () => "path-1",
    });

    const { edges, nodes } = documentToBeatFlow(doc, sceneId);
    expect(nodes).toHaveLength(2);
    expect(edges).toHaveLength(1);
    expect(edges[0]?.source).toBe(narrationId);
    expect(edges[0]?.target).toBe("choice-1");
  });

  it("uses a distinct flow node type for changeActiveSet beats", () => {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    let doc = {
      ...base,
      scenes: base.scenes.map((scene) =>
        scene.id === sceneId
          ? {
              ...scene,
              attachedSetIds: ["stage_a", "stage_b"],
              activeSetId: "stage_a",
            }
          : scene,
      ),
      libraries: {
        ...base.libraries,
        sets: [
          { id: "stage_a", name: "Stage A", locations: [] },
          { id: "stage_b", name: "Stage B", locations: [] },
        ],
      },
    };
    doc = addBeat(doc, sceneId, "changeActiveSet", {
      beatId: "cut-beat",
      createId: () => "cut-beat",
    });
    const cut = doc.beats.find((beat) => beat.id === "cut-beat");
    expect(cut?.body).toEqual({ setId: "stage_a" });

    const { nodes } = documentToBeatFlow(doc, sceneId);
    const cutNode = nodes.find((node) => node.id === "cut-beat");
    expect(cutNode?.type).toBe("changeActiveSet");
    expect(cutNode?.data).toMatchObject({
      label: expect.any(String),
      targetSetLabel: "Stage A",
    });
  });

  it("exposes narration pacing badges for scene graph nodes", () => {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    const entryId = base.entry.beatId;
    let doc = setNarrationText(base, entryId, "Auto line.");
    doc = addBeat(doc, sceneId, "narration", {
      beatId: "narration-continue",
      title: "Held line",
      createId: () => "narration-continue",
    });
    const held = doc.beats.find((beat) => beat.id === "narration-continue")!;
    doc = {
      ...doc,
      beats: doc.beats.map((beat) =>
        beat.id === "narration-continue"
          ? { ...held, body: { text: "Held.", showContinue: true } }
          : beat,
      ),
    };

    const { nodes } = documentToBeatFlow(doc, sceneId);
    expect(nodes.find((node) => node.id === entryId)?.data).toMatchObject({
      narrationPacingBadge: "Auto",
    });
    expect(nodes.find((node) => node.id === "narration-continue")?.data).toMatchObject({
      narrationPacingBadge: "Continue",
    });
  });

  it("renders dashed remote hints for cross-scene choice paths", () => {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    let doc = addScene(base, {
      sceneId: "scene-2",
      beatId: "entry-scene-2",
      title: "Scene 2",
      createId: () => "scene-2",
    });
    doc = addBeat(doc, sceneId, "choice", {
      beatId: "choice-1",
      createId: () => "choice-1",
    });
    doc = addInScenePath(doc, "choice-1", undefined, {
      edgeId: "path-remote",
      label: "A",
      kind: "choice",
      createId: () => "path-remote",
    });
    doc = updateBeatPathTarget(doc, "path-remote", "entry-scene-2");

    const { edges, nodes } = documentToBeatFlow(doc, sceneId);
    expect(nodes.some((node) => node.type === "remoteEntry")).toBe(true);
    expect(edges.some((edge) => edge.id === "path-remote" && edge.style?.strokeDasharray)).toBe(
      true,
    );
  });

  it("selects and opens a beat when a canvas node is double-clicked", () => {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    const entryBeatId = base.entry.beatId;
    const doc = addBeat(base, sceneId, "narration", {
      beatId: "beat-follow-up",
      title: "Follow up",
      createId: () => "beat-follow-up",
    });
    const onSelectBeat = vi.fn();
    const onOpenBeat = vi.fn();
    render(
      <BeatCanvas
        document={doc}
        sceneId={sceneId}
        selectedBeatId={entryBeatId}
        onSelectBeat={onSelectBeat}
        onAddBeat={() => {}}
        onNodePositionChange={() => {}}
        onConnectBeats={() => {}}
        onOpenBeat={onOpenBeat}
      />,
    );
    reactFlowCapture.onNodeDoubleClick?.(
      { preventDefault: () => {} } as React.MouseEvent,
      { id: "beat-follow-up" },
    );
    expect(onSelectBeat).toHaveBeenCalledWith("beat-follow-up");
    expect(onOpenBeat).toHaveBeenCalledWith("beat-follow-up");
  });

  it("ignores double-click on remote entry nodes", () => {
    const base = createTestMinimalStoryDocument();
    let doc = addScene(base, {
      sceneId: "scene-2",
      beatId: "entry-scene-2",
      title: "Scene 2",
      createId: () => "scene-2",
    });
    doc = addBeat(doc, base.entry.sceneId, "choice", {
      beatId: "choice-1",
      createId: () => "choice-1",
    });
    doc = addInScenePath(doc, "choice-1", undefined, {
      edgeId: "path-remote",
      label: "A",
      kind: "choice",
      createId: () => "path-remote",
    });
    doc = updateBeatPathTarget(doc, "path-remote", "entry-scene-2");
    const onOpenBeat = vi.fn();
    render(
      <BeatCanvas
        document={doc}
        sceneId={base.entry.sceneId}
        selectedBeatId="choice-1"
        onSelectBeat={() => {}}
        onAddBeat={() => {}}
        onNodePositionChange={() => {}}
        onConnectBeats={() => {}}
        onOpenBeat={onOpenBeat}
      />,
    );
    reactFlowCapture.onNodeDoubleClick?.(
      { preventDefault: () => {} } as React.MouseEvent,
      { id: "remote:entry-scene-2" },
    );
    expect(onOpenBeat).not.toHaveBeenCalled();
  });

  it("disables Open beat when nothing is selected", () => {
    const base = createTestMinimalStoryDocument();
    render(
      <BeatCanvas
        document={base}
        sceneId={base.entry.sceneId}
        onSelectBeat={() => {}}
        onAddBeat={() => {}}
        onNodePositionChange={() => {}}
        onConnectBeats={() => {}}
        onOpenBeat={() => {}}
      />,
    );
    const openBeat = screen.getByRole("button", { name: /^open beat$/i });
    expect(openBeat).toHaveAttribute("aria-disabled", "true");
    expect(openBeat).toHaveClass("opacity-50");
  });

  it("uses path vocabulary on the canvas toolbar, not edge", () => {
    const base = createTestMinimalStoryDocument();
    const view = render(
      <BeatCanvas
        document={base}
        sceneId={base.entry.sceneId}
        onSelectBeat={() => {}}
        onAddBeat={() => {}}
        onNodePositionChange={() => {}}
        onConnectBeats={() => {}}
      />,
    );
    const toolbar = within(view.getByTestId("beat-canvas-toolbar"));
    expect(toolbar.getByRole("button", { name: /add beat/i })).toBeInTheDocument();
    expect(toolbar.queryByText(/\bedge\b/i)).toBeNull();
    expect(toolbar.queryByLabelText(/beat kind/i)).toBeNull();
    expect(document.getElementById("beat-kind-select")).toBeNull();
  });

  it("omits Dialog from the Add beat menu when the story is not converted", async () => {
    const user = setupUser();
    const unconverted = createTestMinimalStoryDocument();
    const view = render(
      <BeatCanvas
        document={unconverted}
        sceneId={unconverted.entry.sceneId}
        onSelectBeat={() => {}}
        onAddBeat={() => {}}
        onNodePositionChange={() => {}}
        onConnectBeats={() => {}}
      />,
    );
    stubBeatCanvasPaneRect(beatCanvasPaneRect);
    await user.click(
      within(view.getByTestId("beat-canvas-toolbar")).getByRole("button", { name: /add beat/i }),
    );
    expect(screen.queryByRole("menuitem", { name: /^dialog$/i })).toBeNull();
  });

  it("lists Dialog in the Add beat menu when the story is converted", async () => {
    const user = setupUser();
    const base = createTestMinimalStoryDocument();
    const converted = {
      ...base,
      beats: [
        ...base.beats,
        {
          id: "live_set_signal",
          sceneId: base.entry.sceneId,
          kind: "liveSet",
          name: "Live Set",
          title: "Live Set",
          body: { listeners: [] },
          beatListeners: [],
        },
      ],
    };
    const view = render(
      <BeatCanvas
        document={converted}
        sceneId={converted.entry.sceneId}
        onSelectBeat={() => {}}
        onAddBeat={() => {}}
        onNodePositionChange={() => {}}
        onConnectBeats={() => {}}
      />,
    );
    stubBeatCanvasPaneRect(beatCanvasPaneRect);
    await user.click(
      within(view.getByTestId("beat-canvas-toolbar")).getByRole("button", { name: /add beat/i }),
    );
    expect(screen.getByRole("menuitem", { name: /^dialog$/i })).toBeInTheDocument();
  });

  it("adds narration or choice from the Add beat menu", async () => {
    const user = setupUser();
    const onAddBeat = vi.fn();
    const base = createTestMinimalStoryDocument();
    const view = render(
      <BeatCanvas
        document={base}
        sceneId={base.entry.sceneId}
        onSelectBeat={() => {}}
        onAddBeat={onAddBeat}
        onNodePositionChange={() => {}}
        onConnectBeats={() => {}}
      />,
    );
    stubBeatCanvasPaneRect(beatCanvasPaneRect);
    await user.click(within(view.getByTestId("beat-canvas-toolbar")).getByRole("button", { name: /add beat/i }));
    await user.click(screen.getByRole("menuitem", { name: /narration/i }));
    expect(onAddBeat).toHaveBeenCalledWith("narration", expect.any(Object));

    await user.click(within(view.getByTestId("beat-canvas-toolbar")).getByRole("button", { name: /add beat/i }));
    await user.click(screen.getByRole("menuitem", { name: /^choice$/i }));
    expect(onAddBeat).toHaveBeenCalledWith("choice", expect.any(Object));
  });

  it("passes viewport-derived flow position when adding from the menu", async () => {
    const user = setupUser();
    const onAddBeat = vi.fn();
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    beatCanvasPaneRect = { left: 100, top: 80, width: 400, height: 300 };
    screenToFlowPositionMock.mockImplementation(({ x, y }) => ({
      x: x - 50,
      y: y - 20,
    }));

    const view = render(
      <BeatCanvas
        document={base}
        sceneId={sceneId}
        onSelectBeat={() => {}}
        onAddBeat={onAddBeat}
        onNodePositionChange={() => {}}
        onConnectBeats={() => {}}
      />,
    );
    stubBeatCanvasPaneRect(beatCanvasPaneRect);

    await user.click(within(view.getByTestId("beat-canvas-toolbar")).getByRole("button", { name: /add beat/i }));
    await user.click(screen.getByRole("menuitem", { name: /narration/i }));

    expect(screenToFlowPositionMock).toHaveBeenCalledWith({ x: 300, y: 230 });
    expect(onAddBeat).toHaveBeenCalledWith("narration", { x: 342, y: 170 });
  });
});

const reactFlowCapture: {
  onNodesChange?: (changes: unknown[]) => void;
  onNodeDoubleClick?: (event: React.MouseEvent, node: { id: string }) => void;
  onEdgeClick?: (event: React.MouseEvent, edge: { id: string }) => void;
  onEdgesDelete?: (edges: { id: string }[]) => void;
  onConnect?: (connection: { source: string; target: string; sourceHandle: string | null; targetHandle: string | null }) => void;
  nodes?: { id: string; position: { x: number; y: number } }[];
} = {};

let beatCanvasPaneRect = { left: 0, top: 0, width: 800, height: 600 };
const screenToFlowPositionMock = vi.fn(({ x, y }: { x: number; y: number }) => ({
  x,
  y,
}));

vi.mock("@xyflow/react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@xyflow/react")>();
  return {
    ...actual,
    ReactFlowProvider: ({ children }: { children: React.ReactNode }) => children,
    useReactFlow: () => ({ fitView: vi.fn(), screenToFlowPosition: screenToFlowPositionMock }),
    ReactFlow: (props: {
      nodes: { id: string; position: { x: number; y: number } }[];
          onNodesChange?: (changes: unknown[]) => void;
      onNodeDoubleClick?: (
        event: React.MouseEvent,
        node: { id: string },
      ) => void;
      onEdgeClick?: (event: React.MouseEvent, edge: { id: string }) => void;
      onEdgesDelete?: (edges: { id: string }[]) => void;
      onConnect?: typeof reactFlowCapture.onConnect;
    }) => {
      reactFlowCapture.nodes = props.nodes;
      reactFlowCapture.onNodesChange = props.onNodesChange;
      reactFlowCapture.onNodeDoubleClick = props.onNodeDoubleClick;
      reactFlowCapture.onEdgeClick = props.onEdgeClick;
      reactFlowCapture.onEdgesDelete = props.onEdgesDelete;
      reactFlowCapture.onConnect = props.onConnect;
      return <div data-testid="mock-beat-react-flow" />;
    },
    Background: () => null,
    Controls: () => null,
  };
});

describe("beat-canvas controlled drag", () => {
  it("applies onNodesChange while dragging before drag stop persists", () => {
    const base = createTestMinimalStoryDocument();
    const onNodePositionChange = vi.fn();
    render(
      <BeatCanvas
        document={base}
        sceneId={base.entry.sceneId}
        onSelectBeat={() => {}}
        onAddBeat={() => {}}
        onNodePositionChange={onNodePositionChange}
        onConnectBeats={() => {}}
      />,
    );

    expect(reactFlowCapture.onNodesChange).toBeDefined();
    const beatId = base.entry.beatId;
    act(() => {
      reactFlowCapture.onNodesChange?.([
        {
          id: beatId,
          type: "position",
          position: { x: 200, y: 90 },
          dragging: true,
        },
      ]);
    });

    expect(reactFlowCapture.nodes?.find((node) => node.id === beatId)?.position).toEqual({
      x: 200,
      y: 90,
    });
    expect(onNodePositionChange).not.toHaveBeenCalled();
  });

  it("creates no path when a connection starts and ends on the same beat", () => {
    const base = createTestMinimalStoryDocument();
    const onConnectBeats = vi.fn();
    render(
      <BeatCanvas
        document={base}
        sceneId={base.entry.sceneId}
        onSelectBeat={() => {}}
        onAddBeat={() => {}}
        onNodePositionChange={() => {}}
        onConnectBeats={onConnectBeats}
      />,
    );
    const beatId = base.entry.beatId;

    reactFlowCapture.onConnect?.({
      source: beatId,
      target: beatId,
      sourceHandle: "e",
      targetHandle: "w",
    });

    expect(onConnectBeats).not.toHaveBeenCalled();
  });

  it("renders two outgoing narration edges from the same beat for ambiguous traversal", () => {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    const entryId = base.entry.beatId;
    let doc = addBeat(base, sceneId, "choice", {
      beatId: "choice-1",
      createId: () => "choice-1",
    });
    doc = addBeat(doc, sceneId, "narration", {
      beatId: "narration-3",
      createId: () => "narration-3",
    });
    doc = addInScenePath(doc, entryId, "choice-1", {
      edgeId: "edge-choice",
      createId: () => "edge-choice",
    });
    doc = addInScenePath(doc, entryId, "narration-3", {
      edgeId: "edge-narration",
      createId: () => "edge-narration",
    });

    const flow = documentToBeatFlow(doc, sceneId);
    const outgoing = flow.edges.filter((edge) => edge.source === entryId);
    expect(outgoing).toHaveLength(2);
    expect(outgoing.map((edge) => edge.target).sort()).toEqual([
      "choice-1",
      "narration-3",
    ]);
  });

  it("sets edge handles from stored anchors and defaults to east and west", () => {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    const narrationId = base.entry.beatId;
    let doc = addBeat(base, sceneId, "choice", {
      beatId: "choice-1",
      createId: () => "choice-1",
    });
    doc = addInScenePath(doc, narrationId, "choice-1", {
      edgeId: "path-1",
      kind: "default",
      createId: () => "path-1",
    });

    const defaultFlow = documentToBeatFlow(doc, sceneId);
    expect(defaultFlow.edges[0]?.sourceHandle).toBe("e");
    expect(defaultFlow.edges[0]?.targetHandle).toBe("w");

    doc = setBeatPathAnchors(doc, "path-1", { from: "s", to: "n" });
    const anchoredFlow = documentToBeatFlow(doc, sceneId);
    expect(anchoredFlow.edges[0]?.sourceHandle).toBe("s");
    expect(anchoredFlow.edges[0]?.targetHandle).toBe("n");
  });

  it("deletes a selected connection via toolbar button or keyboard delete", async () => {
    const user = setupUser();
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    const entryId = base.entry.beatId;
    let doc = addBeat(base, sceneId, "narration", {
      beatId: "beat-2",
      createId: () => "beat-2",
    });
    doc = addInScenePath(doc, entryId, "beat-2", {
      edgeId: "edge-1",
      createId: () => "edge-1",
    });
    const onDeleteBeatPath = vi.fn();
    const onEditBeatPath = vi.fn();

    render(
      <BeatCanvas
        document={doc}
        sceneId={sceneId}
        onSelectBeat={() => {}}
        onAddBeat={() => {}}
        onNodePositionChange={() => {}}
        onConnectBeats={() => {}}
        onDeleteBeatPath={onDeleteBeatPath}
        onEditBeatPath={onEditBeatPath}
      />,
    );

    expect(screen.queryByRole("button", { name: "Delete connection" })).toBeNull();

    act(() => {
      reactFlowCapture.onEdgeClick?.(
        { preventDefault: () => {} } as React.MouseEvent,
        { id: "edge-1" },
      );
    });

    expect(screen.getByRole("button", { name: "Edit connection" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Open beat" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );

    await user.click(screen.getByRole("button", { name: "Delete connection" }));
    expect(onDeleteBeatPath).toHaveBeenCalledWith("edge-1");

    act(() => {
      reactFlowCapture.onEdgesDelete?.([{ id: "edge-1" }]);
    });
    expect(onDeleteBeatPath).toHaveBeenCalledTimes(2);
  });

  function docWithEdge() {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    let doc = addBeat(base, sceneId, "narration", {
      beatId: "beat-2",
      createId: () => "beat-2",
    });
    doc = addInScenePath(doc, base.entry.beatId, "beat-2", {
      edgeId: "edge-1",
      createId: () => "edge-1",
    });
    return { doc, sceneId };
  }

  it("opens the Edit connection dialog when Enter is pressed on a selected path", async () => {
    const user = setupUser();
    const { doc, sceneId } = docWithEdge();
    const onEditBeatPath = vi.fn();
    render(
      <BeatCanvas
        document={doc}
        sceneId={sceneId}
        onSelectBeat={() => {}}
        onAddBeat={() => {}}
        onNodePositionChange={() => {}}
        onConnectBeats={() => {}}
        onEditBeatPath={onEditBeatPath}
      />,
    );
    act(() => {
      reactFlowCapture.onEdgeClick?.(
        { preventDefault: () => {} } as React.MouseEvent,
        { id: "edge-1" },
      );
    });
    screen.getByTestId("beat-canvas-pane").focus();
    await user.keyboard("{Enter}");
    expect(onEditBeatPath).toHaveBeenCalledWith("edge-1");
  });

  it("does not intercept Enter on a dialog button while a path stays selected", async () => {
    const user = setupUser();
    const { doc, sceneId } = docWithEdge();
    const onSave = vi.fn();
    const onEditBeatPath = vi.fn();
    render(
      <>
        <BeatCanvas
          document={doc}
          sceneId={sceneId}
          onSelectBeat={() => {}}
          onAddBeat={() => {}}
          onNodePositionChange={() => {}}
          onConnectBeats={() => {}}
          onEditBeatPath={onEditBeatPath}
        />
        <ConnectionEditDialog
          open
          document={doc}
          pathId="edge-1"
          onOpenChange={() => {}}
          onSave={onSave}
        />
      </>,
    );
    act(() => {
      reactFlowCapture.onEdgeClick?.(
        { preventDefault: () => {} } as React.MouseEvent,
        { id: "edge-1" },
      );
    });
    const save = screen.getByRole("button", { name: /save connection/i });
    save.focus();
    await user.keyboard("{Enter}");
    expect(onSave).toHaveBeenCalledWith("edge-1", expect.any(Object));
    expect(onEditBeatPath).not.toHaveBeenCalled();
  });
});

describe("beat-canvas narration persistence (store integration)", () => {
  it("keeps narration text on the document when updated via mutations", () => {
    const base = createTestMinimalStoryDocument();
    const updated = setNarrationText(base, base.entry.beatId, "Hello narrator.");
    expect(
      (updated.beats.find((b) => b.id === base.entry.beatId)?.body as { text: string })
        .text,
    ).toBe("Hello narrator.");
  });
});