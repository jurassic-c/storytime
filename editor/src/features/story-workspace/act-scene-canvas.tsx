import {
  Background,
  Controls,
  ReactFlow,
  ReactFlowProvider,
  type Node,
  type Edge,
  type NodeDragHandler,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";

import { actSceneNodeTypes } from "./act-scene-nodes.js";
import { applyFlowNodeChanges } from "./flow-node-changes.js";
import type { StoryGraphDocument } from "./story-document-types.js";
import { actDisplayName } from "./entity-display-name.js";
import { getActSceneLayout } from "./editor-layout.js";
import {
  actSceneFlowEdges,
  getStoryEntrySceneId,
  listScenesForAct,
} from "./story-graph-mutations.js";

type ActSceneCanvasProps = {
  document: StoryGraphDocument;
  selectedSceneId?: string | null;
  selectedActId?: string | null;
  onSelectScene: (sceneId: string) => void;
  onSelectAct?: (actId: string) => void;
  onOpenScene?: (sceneId: string) => void;
  onAddScene: () => void;
  onNodePositionChange: (nodeId: string, position: { x: number; y: number }) => void;
};

const DEFAULT_ACT_POSITION = { x: 60, y: 180 };

function documentToFlow(
  document: StoryGraphDocument,
  selectedSceneId?: string | null,
  selectedActId?: string | null,
): { nodes: Node[]; edges: Edge[] } {
  const layout = getActSceneLayout(document);
  const act = document.acts[0];
  if (!act) {
    return { nodes: [], edges: [] };
  }
  const entrySceneId = getStoryEntrySceneId(document);
  const scenes = listScenesForAct(document, act.id);

  const nodes: Node[] = [
    {
      id: act.id,
      type: "act",
      position: layout[act.id] ?? DEFAULT_ACT_POSITION,
      data: { label: actDisplayName(act), kind: "act" },
      draggable: true,
      selectable: true,
      selected: selectedActId === act.id,
    },
    ...scenes.map((scene, index) => ({
      id: scene.id,
      type: "scene" as const,
      position:
        layout[scene.id] ??
        ({
          x: 280,
          y: 60 + index * 120,
        } satisfies { x: number; y: number }),
      data: {
        label: scene.name?.trim().length ? scene.name : scene.title,
        kind: "scene",
        isStoryEntry: scene.id === entrySceneId,
      },
      draggable: true,
      selected: selectedSceneId === scene.id,
    })),
  ];

  const edges: Edge[] = actSceneFlowEdges(document).map((edge) => ({
    id: edge.id,
    source: edge.fromActId,
    target: edge.toSceneId,
    label: "Scene entry",
  }));

  return { nodes, edges };
}

function ActSceneFlowInner({
  document,
  selectedSceneId,
  selectedActId,
  onSelectScene,
  onSelectAct,
  onOpenScene,
  onAddScene,
  onNodePositionChange,
}: ActSceneCanvasProps) {
  const { nodes: derivedNodes, edges } = useMemo(
    () => documentToFlow(document, selectedSceneId, selectedActId),
    [document, selectedActId, selectedSceneId],
  );
  const [nodes, setNodes] = useState<Node[]>(derivedNodes);

  useEffect(() => {
    setNodes(derivedNodes);
  }, [derivedNodes]);

  const onNodesChange = useCallback((changes: Parameters<typeof applyFlowNodeChanges>[1]) => {
    setNodes((current) => applyFlowNodeChanges(current, changes));
  }, []);

  const onNodeClick = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      if (node.data?.kind === "act") {
        onSelectAct?.(node.id);
        return;
      }
      if (node.data?.kind === "scene") {
        onSelectScene(node.id);
      }
    },
    [onSelectAct, onSelectScene],
  );

  const onNodeDoubleClick = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      if (node.data?.kind !== "scene" || !onOpenScene) {
        return;
      }
      onSelectScene(node.id);
      onOpenScene(node.id);
    },
    [onOpenScene, onSelectScene],
  );

  const onNodeDragStop: NodeDragHandler = useCallback(
    (_event, node) => {
      onNodePositionChange(node.id, node.position);
    },
    [onNodePositionChange],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col" aria-label="Act and scene graph">
      <div className="relative z-10 mb-3 flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11"
          data-testid="add-scene"
          onClick={onAddScene}
        >
          Add scene
        </Button>
      </div>
      <div className="relative min-h-56 flex-1 rounded-lg border bg-muted/30">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={actSceneNodeTypes}
          fitView
          onNodesChange={onNodesChange}
          onNodeClick={onNodeClick}
          onNodeDoubleClick={onNodeDoubleClick}
          onNodeDragStop={onNodeDragStop}
        >
          <Background gap={16} />
          <Controls showInteractive={false} />
        </ReactFlow>
        <p className="pointer-events-none absolute right-4 top-4 max-w-xs text-xs text-muted-foreground">
          Scenes 2–3 are reached via beat-level choice options (A/B), not act/scene links.
        </p>
      </div>
    </div>
  );
}

export function ActSceneCanvas(props: ActSceneCanvasProps) {
  return (
    <ReactFlowProvider>
      <ActSceneFlowInner {...props} />
    </ReactFlowProvider>
  );
}

export { documentToFlow };