import { render, screen } from "@testing-library/react";
import { act } from "react";
import { describe, expect, it, vi } from "vitest";

import { createTestMinimalStoryDocument } from "./story-document-types.js";
import { addScene } from "./story-graph-mutations.js";
import { ActSceneCanvas, documentToFlow } from "./act-scene-canvas.js";
import { setupUser } from "@/test/setup-user";

describe("act-scene-canvas", () => {
  it("renders only one act-to-entry-scene edge", () => {
    const doc = addScene(createTestMinimalStoryDocument(), {
      sceneId: "scene-2",
      beatId: "beat-2",
      createId: () => "x",
    });
    const { edges, nodes } = documentToFlow(doc);
    expect(edges).toHaveLength(1);
    expect(edges[0]?.target).toBe(`${doc.id}_scene_1`);
    expect(nodes.filter((n) => n.data?.kind === "scene")).toHaveLength(2);
  });

  it("invokes onAddScene from the toolbar", async () => {
    const user = setupUser();
    const onAddScene = vi.fn();
    render(
      <ActSceneCanvas
        document={createTestMinimalStoryDocument()}
        onSelectScene={() => {}}
        onAddScene={onAddScene}
        onNodePositionChange={() => {}}
      />,
    );
    await user.click(screen.getByTestId("add-scene"));
    expect(onAddScene).toHaveBeenCalled();
  });
});

const actSceneFlowCapture: {
  onNodesChange?: (changes: unknown[]) => void;
  onNodeClick?: (event: React.MouseEvent, node: { id: string; data?: { kind?: string } }) => void;
  onNodeDoubleClick?: (
    event: React.MouseEvent,
    node: { id: string; data?: { kind?: string } },
  ) => void;
  nodes?: { id: string; position: { x: number; y: number } }[];
} = {};

vi.mock("@xyflow/react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@xyflow/react")>();
  return {
    ...actual,
    ReactFlowProvider: ({ children }: { children: React.ReactNode }) => children,
    ReactFlow: (props: {
      nodes: { id: string; position: { x: number; y: number } }[];
      onNodesChange?: (changes: unknown[]) => void;
      onNodeClick?: (
        event: React.MouseEvent,
        node: { id: string; data?: { kind?: string } },
      ) => void;
      onNodeDoubleClick?: (
        event: React.MouseEvent,
        node: { id: string; data?: { kind?: string } },
      ) => void;
    }) => {
      actSceneFlowCapture.nodes = props.nodes;
      actSceneFlowCapture.onNodesChange = props.onNodesChange;
      actSceneFlowCapture.onNodeClick = props.onNodeClick;
      actSceneFlowCapture.onNodeDoubleClick = props.onNodeDoubleClick;
      return <div data-testid="mock-act-react-flow" />;
    },
    Background: () => null,
    Controls: () => null,
  };
});

describe("act-scene-canvas scene open", () => {
  it("selects a scene on single click without opening", () => {
    const doc = createTestMinimalStoryDocument();
    const onSelectScene = vi.fn();
    const onOpenScene = vi.fn();
    render(
      <ActSceneCanvas
        document={doc}
        onSelectScene={onSelectScene}
        onOpenScene={onOpenScene}
        onAddScene={() => {}}
        onNodePositionChange={() => {}}
      />,
    );
    const sceneId = doc.entry.sceneId;
    actSceneFlowCapture.onNodeClick?.(
      { preventDefault: () => {} } as React.MouseEvent,
      { id: sceneId, data: { kind: "scene" } },
    );
    expect(onSelectScene).toHaveBeenCalledWith(sceneId);
    expect(onOpenScene).not.toHaveBeenCalled();
  });

  it("selects then opens a scene on double click", () => {
    const doc = addScene(createTestMinimalStoryDocument(), {
      sceneId: "scene-2",
      beatId: "beat-2",
      title: "Scene 2",
      createId: () => "x",
    });
    const onSelectScene = vi.fn();
    const onOpenScene = vi.fn();
    render(
      <ActSceneCanvas
        document={doc}
        onSelectScene={onSelectScene}
        onOpenScene={onOpenScene}
        onAddScene={() => {}}
        onNodePositionChange={() => {}}
      />,
    );
    actSceneFlowCapture.onNodeDoubleClick?.(
      { preventDefault: () => {} } as React.MouseEvent,
      { id: "scene-2", data: { kind: "scene" } },
    );
    expect(onSelectScene).toHaveBeenCalledWith("scene-2");
    expect(onOpenScene).toHaveBeenCalledWith("scene-2");
  });

  it("selects an act on single click", () => {
    const doc = createTestMinimalStoryDocument();
    const onSelectAct = vi.fn();
    render(
      <ActSceneCanvas
        document={doc}
        onSelectScene={() => {}}
        onSelectAct={onSelectAct}
        onAddScene={() => {}}
        onNodePositionChange={() => {}}
      />,
    );
    const actId = doc.acts[0]!.id;
    actSceneFlowCapture.onNodeClick?.(
      { preventDefault: () => {} } as React.MouseEvent,
      { id: actId, data: { kind: "act" } },
    );
    expect(onSelectAct).toHaveBeenCalledWith(actId);
  });

  it("marks the selected act node in the flow graph", () => {
    const doc = createTestMinimalStoryDocument();
    const actId = doc.acts[0]!.id;
    const { nodes } = documentToFlow(doc, null, actId);
    const actNode = nodes.find((node) => node.id === actId);
    expect(actNode?.selected).toBe(true);
  });

  it("ignores double click on act nodes", () => {
    const doc = createTestMinimalStoryDocument();
    const onOpenScene = vi.fn();
    render(
      <ActSceneCanvas
        document={doc}
        onSelectScene={() => {}}
        onOpenScene={onOpenScene}
        onAddScene={() => {}}
        onNodePositionChange={() => {}}
      />,
    );
    actSceneFlowCapture.onNodeDoubleClick?.(
      { preventDefault: () => {} } as React.MouseEvent,
      { id: doc.acts[0]!.id, data: { kind: "act" } },
    );
    expect(onOpenScene).not.toHaveBeenCalled();
  });
});

describe("act-scene-canvas controlled drag", () => {
  it("applies onNodesChange while dragging", () => {
    const doc = createTestMinimalStoryDocument();
    render(
      <ActSceneCanvas
        document={doc}
        onSelectScene={() => {}}
        onAddScene={() => {}}
        onNodePositionChange={() => {}}
      />,
    );

    const sceneId = doc.entry.sceneId;
    act(() => {
      actSceneFlowCapture.onNodesChange?.([
        {
          id: sceneId,
          type: "position",
          position: { x: 300, y: 120 },
          dragging: true,
        },
      ]);
    });

    expect(
      actSceneFlowCapture.nodes?.find((node) => node.id === sceneId)?.position,
    ).toEqual({
      x: 300,
      y: 120,
    });
  });
});