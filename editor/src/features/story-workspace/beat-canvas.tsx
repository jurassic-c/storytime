import {
  Background,
  Controls,
  ReactFlow,
  ReactFlowProvider,
  ConnectionMode,
  type Connection,
  type Edge,
  type Node,
  type NodeDragHandler,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useReactFlow } from "@xyflow/react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import {
  beatLayoutForCollision,
  ESTIMATED_NODE_HEIGHT_PX,
  ESTIMATED_NODE_WIDTH_PX,
  nudgeBeatAddPosition,
} from "./beat-add-position.js";
import { beatDisplayName, sceneDisplayName } from "./entity-display-name.js";
import { beatNodeTypes } from "./beat-nodes.js";
import { applyFlowNodeChanges } from "./flow-node-changes.js";
import type { StoryGraphDocument } from "./story-document-types.js";
import { isConvertedStoryDocument } from "./live-set-editor.js";
import {
  countDialogLines,
  liveSetListenerCount,
  parseDialogBeatBody,
  readMoveCharacterBody,
  readTimerBeatBody,
} from "@storytime/schema";

import {
  type BeatPathAnchor,
  getBeatLayout,
  isBeatPathAnchor,
  resolveBeatPathAnchor,
} from "./editor-layout.js";
import { gateSummaryLabel } from "./story-effects/gate-condition-rows.js";
import {
  beatById,
  beatsForScene,
  crossScenePathsFromScene,
  inSceneBeatPaths,
  outgoingBeatPaths,
} from "./story-graph-mutations.js";

type BeatCanvasProps = {
  document: StoryGraphDocument;
  sceneId: string;
  selectedBeatId?: string | null;
  onSelectBeat: (beatId: string) => void;
  onDeselectBeat?: () => void;
  onAddBeat: (
    kind:
      | "narration"
      | "choice"
      | "changeActiveSet"
      | "moveCharacter"
      | "timer"
      | "liveSet"
      | "dialog",
    position?: { x: number; y: number },
  ) => void;
  onNodePositionChange: (beatId: string, position: { x: number; y: number }) => void;
  onConnectBeats: (
    fromBeatId: string,
    toBeatId: string,
    anchors?: { from: BeatPathAnchor; to: BeatPathAnchor },
  ) => void;
  onDeleteBeatPath?: (pathId: string) => void;
  onEditBeatPath?: (pathId: string) => void;
  onOpenBeat?: (beatId: string) => void;
  focusBeatId?: string | null;
  sceneCanvasFocusToken?: number;
};

function endpointAnchorsForSelectedEdge(
  document: StoryGraphDocument,
  sceneId: string,
  selectedEdgeId: string | null | undefined,
): {
  byNodeId: Map<string, BeatPathAnchor[]>;
  byRemoteId: Map<string, BeatPathAnchor[]>;
} {
  const byNodeId = new Map<string, BeatPathAnchor[]>();
  const byRemoteId = new Map<string, BeatPathAnchor[]>();
  if (!selectedEdgeId) {
    return { byNodeId, byRemoteId };
  }
  const path = document.edges.beat.find((item) => item.id === selectedEdgeId);
  if (!path?.toBeatId) {
    return { byNodeId, byRemoteId };
  }
  const fromAnchor = resolveBeatPathAnchor(document, selectedEdgeId, "from");
  const toAnchor = resolveBeatPathAnchor(document, selectedEdgeId, "to");
  byNodeId.set(path.fromBeatId, [fromAnchor]);
  const toBeat = beatById(document, path.toBeatId);
  if (toBeat?.sceneId === sceneId) {
    byNodeId.set(path.toBeatId, [toAnchor]);
  } else {
    byRemoteId.set(path.toBeatId, [toAnchor]);
  }
  return { byNodeId, byRemoteId };
}

function documentToBeatFlow(
  document: StoryGraphDocument,
  sceneId: string,
  selectedBeatId?: string | null,
  selectedEdgeId?: string | null,
): { nodes: Node[]; edges: Edge[] } {
  const layout = getBeatLayout(document, sceneId);
  const { byNodeId, byRemoteId } = endpointAnchorsForSelectedEdge(
    document,
    sceneId,
    selectedEdgeId,
  );
  const scene = document.scenes.find((item) => item.id === sceneId);
  const beats = beatsForScene(document, sceneId);

  const nodes: Node[] = beats.map((beat, index) => {
    const choicePaths = outgoingBeatPaths(document, beat.id).filter(
      (path) => path.kind === "choice" && path.toBeatId,
    );
    if (beat.kind === "moveCharacter") {
      const { steps } = readMoveCharacterBody(beat);
      return {
        id: beat.id,
        type: "moveCharacter",
        position: layout[beat.id] ?? { x: 80 + index * 220, y: 180 },
        data: {
          label: beatDisplayName(beat),
          stepCount: steps.length,
          isEntryBeat: scene?.entryBeatId === beat.id,
          visibleEndpointAnchors: byNodeId.get(beat.id),
        },
        draggable: true,
        selected: selectedBeatId === beat.id,
      };
    }
    if (beat.kind === "liveSet") {
      const listenerCount = liveSetListenerCount(beat);
      return {
        id: beat.id,
        type: "liveSet",
        position: layout[beat.id] ?? { x: 80 + index * 220, y: 180 },
        data: {
          label: beatDisplayName(beat),
          listenerCount,
          isEntryBeat: scene?.entryBeatId === beat.id,
          visibleEndpointAnchors: byNodeId.get(beat.id),
        },
        draggable: true,
        selected: selectedBeatId === beat.id,
      };
    }
    if (beat.kind === "timer") {
      const body = readTimerBeatBody(beat);
      return {
        id: beat.id,
        type: "timer",
        position: layout[beat.id] ?? { x: 80 + index * 220, y: 180 },
        data: {
          label: beatDisplayName(beat),
          durationSeconds: body ? body.durationMs / 1000 : null,
          isEntryBeat: scene?.entryBeatId === beat.id,
          visibleEndpointAnchors: byNodeId.get(beat.id),
        },
        draggable: true,
        selected: selectedBeatId === beat.id,
      };
    }
    if (beat.kind === "dialog") {
      const dialogBody = parseDialogBeatBody(beat);
      const lineCount = dialogBody ? countDialogLines(dialogBody) : 0;
      return {
        id: beat.id,
        type: "dialog",
        position: layout[beat.id] ?? { x: 80 + index * 220, y: 180 },
        data: {
          label: beatDisplayName(beat),
          lineCount,
          isEntryBeat: scene?.entryBeatId === beat.id,
          visibleEndpointAnchors: byNodeId.get(beat.id),
        },
        draggable: true,
        selected: selectedBeatId === beat.id,
      };
    }
    if (beat.kind === "changeActiveSet") {
      const body = beat.body as { setId?: string } | undefined;
      const targetSetId = typeof body?.setId === "string" ? body.setId : "";
      const targetSet = document.libraries.sets?.find((item) => item.id === targetSetId);
      return {
        id: beat.id,
        type: "changeActiveSet",
        position: layout[beat.id] ?? { x: 80 + index * 220, y: 180 },
        data: {
          label: beatDisplayName(beat),
          targetSetLabel:
            targetSet?.name ?? targetSet?.title ?? (targetSetId || undefined),
          isEntryBeat: scene?.entryBeatId === beat.id,
          visibleEndpointAnchors: byNodeId.get(beat.id),
        },
        draggable: true,
        selected: selectedBeatId === beat.id,
      };
    }
    const narrationBody =
      beat.kind === "narration" &&
      beat.body != null &&
      typeof beat.body === "object"
        ? (beat.body as { showContinue?: boolean })
        : undefined;
    const narrationPacingBadge =
      beat.kind === "narration"
        ? narrationBody?.showContinue === true
          ? "Continue"
          : "Auto"
        : undefined;

    return {
      id: beat.id,
      type: "beat",
      position: layout[beat.id] ?? { x: 80 + index * 220, y: 180 },
      data: {
        label: beatDisplayName(beat),
        kind: beat.kind === "choice" ? "choice" : "narration",
        isEntryBeat: scene?.entryBeatId === beat.id,
        optionCount: beat.kind === "choice" ? choicePaths.length : undefined,
        narrationPacingBadge,
        visibleEndpointAnchors: byNodeId.get(beat.id),
      },
      draggable: true,
      selected: selectedBeatId === beat.id,
    };
  });

  const edges: Edge[] = inSceneBeatPaths(document, sceneId)
    .filter((path) => path.toBeatId)
    .map((path) => {
      const gated = (path.gates ?? []).length > 0 || path.isElse === true;
      const summary = path.isElse
        ? "Else"
        : (path.gates ?? []).length > 0
          ? gateSummaryLabel(path.gates, false, { compact: true })
          : null;
      return {
        id: path.id,
        source: path.fromBeatId,
        target: path.toBeatId!,
        sourceHandle: resolveBeatPathAnchor(document, path.id, "from"),
        targetHandle: resolveBeatPathAnchor(document, path.id, "to"),
        label: summary ?? path.label,
        style: gated ? { strokeDasharray: "6 4" } : undefined,
      };
    });

  const crossScenePaths = crossScenePathsFromScene(document, sceneId);
  const remoteByBeatId = new Map<string, { label: string; sceneTitle: string }>();

  for (const path of crossScenePaths) {
    if (!path.toBeatId) {
      continue;
    }
    const remoteBeat = beatById(document, path.toBeatId);
    const remoteScene = document.scenes.find((item) => item.id === remoteBeat?.sceneId);
    if (!remoteBeat || !remoteScene) {
      continue;
    }
    if (!remoteByBeatId.has(path.toBeatId)) {
      remoteByBeatId.set(path.toBeatId, {
        label: beatDisplayName(remoteBeat),
        sceneTitle: sceneDisplayName(remoteScene),
      });
    }
    edges.push({
      id: path.id,
      source: path.fromBeatId,
      target: `remote:${path.toBeatId}`,
      sourceHandle: resolveBeatPathAnchor(document, path.id, "from"),
      targetHandle: resolveBeatPathAnchor(document, path.id, "to"),
      label: path.label,
      style: { strokeDasharray: "6 4" },
    });
  }

  let remoteIndex = 0;
  for (const [beatId, remote] of remoteByBeatId) {
    nodes.push({
      id: `remote:${beatId}`,
      type: "remoteEntry",
      position: { x: 520 + remoteIndex * 220, y: 80 + (remoteIndex % 2) * 100 },
      data: {
        label: remote.label,
        sceneTitle: remote.sceneTitle,
        visibleEndpointAnchors: byRemoteId.get(beatId),
      },
      draggable: false,
      selectable: false,
    });
    remoteIndex += 1;
  }

  return { nodes, edges };
}

function BeatFlowInner({
  document,
  sceneId,
  selectedBeatId,
  onSelectBeat,
  onDeselectBeat,
  onAddBeat,
  onNodePositionChange,
  onConnectBeats,
  onDeleteBeatPath,
  onEditBeatPath,
  onOpenBeat,
  focusBeatId,
  sceneCanvasFocusToken = 0,
}: BeatCanvasProps) {
  const paneRef = useRef<HTMLDivElement>(null);
  const { fitView, screenToFlowPosition } = useReactFlow();
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);

  const activeSelectedEdgeIdPreview =
    selectedEdgeId &&
    document.edges.beat.some((path) => path.id === selectedEdgeId)
      ? selectedEdgeId
      : null;
  const canvasSelectedBeatId = activeSelectedEdgeIdPreview ? null : selectedBeatId;

  const { nodes: derivedNodes, edges: derivedEdges } = useMemo(
    () => documentToBeatFlow(document, sceneId, canvasSelectedBeatId, selectedEdgeId),
    [canvasSelectedBeatId, document, sceneId, selectedEdgeId],
  );
  const [nodes, setNodes] = useState<Node[]>(derivedNodes);

  const activeSelectedEdgeId =
    selectedEdgeId && derivedEdges.some((edge) => edge.id === selectedEdgeId)
      ? selectedEdgeId
      : null;
  const openBeatDisabled = selectedBeatId == null || selectedBeatId === "" || activeSelectedEdgeId != null;

  const edges = useMemo(
    () =>
      derivedEdges.map((edge) =>
        edge.id === activeSelectedEdgeId ? { ...edge, selected: true } : edge,
      ),
    [activeSelectedEdgeId, derivedEdges],
  );

  useEffect(() => {
    setNodes(derivedNodes);
  }, [derivedNodes]);

  useEffect(() => {
    if (!focusBeatId) {
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      fitView({
        nodes: [{ id: focusBeatId }],
        duration: 300,
        padding: 0.35,
        maxZoom: 1.2,
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [fitView, focusBeatId]);

  useEffect(() => {
    if (sceneCanvasFocusToken < 1) {
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      fitView({
        duration: 300,
        padding: 0.35,
        maxZoom: 1.2,
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [fitView, sceneCanvasFocusToken]);

  const onNodesChange = useCallback((changes: Parameters<typeof applyFlowNodeChanges>[1]) => {
    setNodes((current) => applyFlowNodeChanges(current, changes));
  }, []);

  const onNodeClick = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      setSelectedEdgeId(null);
      if (node.id.startsWith("remote:")) {
        return;
      }
      onSelectBeat(node.id);
    },
    [onSelectBeat],
  );

  const onEdgeClick = useCallback(
    (_event: React.MouseEvent, edge: Edge) => {
      setSelectedEdgeId(edge.id);
      onDeselectBeat?.();
    },
    [onDeselectBeat],
  );

  const onEdgeDoubleClick = useCallback(
    (_event: React.MouseEvent, edge: Edge) => {
      setSelectedEdgeId(edge.id);
      onEditBeatPath?.(edge.id);
    },
    [onEditBeatPath],
  );

  const onCanvasKeyDown = useCallback(
    (event: React.KeyboardEvent) => {
      if (event.key !== "Enter" || !activeSelectedEdgeId || !onEditBeatPath) {
        return;
      }
      const target = event.target;
      if (!(target instanceof HTMLElement)) {
        return;
      }
      if (
        target.closest('[role="dialog"]') ||
        target.closest("input,textarea,select,[contenteditable=true]")
      ) {
        return;
      }
      if (!paneRef.current?.contains(target)) {
        return;
      }
      event.preventDefault();
      onEditBeatPath(activeSelectedEdgeId);
    },
    [activeSelectedEdgeId, onEditBeatPath],
  );

  const onPaneClick = useCallback(() => {
    setSelectedEdgeId(null);
  }, []);

  const onEdgesDelete = useCallback(
    (deleted: Edge[]) => {
      if (!onDeleteBeatPath) {
        return;
      }
      for (const edge of deleted) {
        onDeleteBeatPath(edge.id);
      }
      setSelectedEdgeId(null);
    },
    [onDeleteBeatPath],
  );

  const onNodeDoubleClick = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      if (node.id.startsWith("remote:")) {
        return;
      }
      if (!onOpenBeat) {
        return;
      }
      onSelectBeat(node.id);
      onOpenBeat(node.id);
    },
    [onOpenBeat, onSelectBeat],
  );

  const onNodeDragStop: NodeDragHandler = useCallback(
    (_event, node) => {
      if (node.id.startsWith("remote:")) {
        return;
      }
      onNodePositionChange(node.id, node.position);
    },
    [onNodePositionChange],
  );

  const isValidConnection = useCallback(
    (connection: Connection | Edge) => connection.source !== connection.target,
    [],
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) {
        return;
      }
      let targetId = connection.target;
      if (targetId.startsWith("remote:")) {
        targetId = targetId.slice("remote:".length);
      }
      // The 64px drop snap can land on the source beat's own port; never author a self-loop.
      if (targetId === connection.source) {
        return;
      }
      const from = isBeatPathAnchor(connection.sourceHandle)
        ? connection.sourceHandle
        : "e";
      const to = isBeatPathAnchor(connection.targetHandle)
        ? connection.targetHandle
        : "w";
      onConnectBeats(connection.source, targetId, { from, to });
    },
    [onConnectBeats],
  );

  const resolveAddBeatPosition = useCallback((): { x: number; y: number } | undefined => {
    const pane = paneRef.current;
    if (!pane) {
      return undefined;
    }
    const rect = pane.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return undefined;
    }
    const flowCenter = screenToFlowPosition({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    });
    const anchoredCenter = {
      x: flowCenter.x - ESTIMATED_NODE_WIDTH_PX / 2,
      y: flowCenter.y - ESTIMATED_NODE_HEIGHT_PX / 2,
    };
    return nudgeBeatAddPosition(anchoredCenter, beatLayoutForCollision(document, sceneId));
  }, [document, sceneId, screenToFlowPosition]);

  const handleAddBeatFromMenu = useCallback(
    (
      kind:
        | "narration"
        | "choice"
        | "changeActiveSet"
        | "moveCharacter"
        | "timer"
        | "liveSet"
        | "dialog",
    ) => {
      const position = resolveAddBeatPosition();
      onAddBeat(kind, position);
    },
    [onAddBeat, resolveAddBeatPosition],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col" aria-label="Scene beat graph">
      <div
        className="relative z-10 mb-3 flex flex-wrap items-end gap-2"
        data-testid="beat-canvas-toolbar"
      >
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="outline" size="sm" className="min-h-11">
              Add beat
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem onSelect={() => handleAddBeatFromMenu("narration")}>
              Narration
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => handleAddBeatFromMenu("choice")}>
              Choice
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => handleAddBeatFromMenu("changeActiveSet")}>
              Change active set
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => handleAddBeatFromMenu("moveCharacter")}>
              Move character(s)
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => handleAddBeatFromMenu("timer")}>
              Timer
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => handleAddBeatFromMenu("liveSet")}>
              Live Set
            </DropdownMenuItem>
            {isConvertedStoryDocument(document) ? (
              <DropdownMenuItem onSelect={() => handleAddBeatFromMenu("dialog")}>
                Dialog
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          type="button"
          variant={activeSelectedEdgeId ? "secondary" : "default"}
          size="sm"
          className={cn("min-h-11", openBeatDisabled && "opacity-50")}
          aria-disabled={openBeatDisabled ? true : undefined}
          onClick={() => {
            if (openBeatDisabled || !selectedBeatId || !onOpenBeat) {
              return;
            }
            onOpenBeat(selectedBeatId);
          }}
        >
          Open beat
        </Button>
        {activeSelectedEdgeId && onEditBeatPath ? (
          <Button
            type="button"
            variant="default"
            size="sm"
            className="min-h-11"
            onClick={() => onEditBeatPath(activeSelectedEdgeId)}
          >
            Edit connection
          </Button>
        ) : null}
        {activeSelectedEdgeId && onDeleteBeatPath ? (
          <Button
            type="button"
            variant="destructive"
            size="sm"
            className="min-h-11"
            onClick={() => {
              onDeleteBeatPath(activeSelectedEdgeId);
              setSelectedEdgeId(null);
            }}
          >
            Delete connection
          </Button>
        ) : null}
      </div>
      <div
        ref={paneRef}
        data-testid="beat-canvas-pane"
        className="relative min-h-56 flex-1 rounded-lg border bg-muted/30"
        tabIndex={-1}
        onKeyDown={onCanvasKeyDown}
      >
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={beatNodeTypes}
          connectionMode={ConnectionMode.Loose}
          // Wider drop snap than React Flow's 20px default: at fit-to-view zoom the
          // 22px anchor handles shrink and a drop on a second fork target (same source
          // handle) otherwise misses (onConnectEnd toHandle=null). Also helps touch.
          connectionRadius={64}
          isValidConnection={isValidConnection}
          fitView
          onNodesChange={onNodesChange}
          onNodeClick={onNodeClick}
          onNodeDoubleClick={onNodeDoubleClick}
          onNodeDragStop={onNodeDragStop}
          onEdgeClick={onEdgeClick}
          onEdgeDoubleClick={onEdgeDoubleClick}
          onEdgesDelete={onEdgesDelete}
          onPaneClick={onPaneClick}
          onConnect={onConnect}
        >
          <Background gap={16} />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
    </div>
  );
}

export function BeatCanvas(props: BeatCanvasProps) {
  return (
    <ReactFlowProvider>
      <BeatFlowInner {...props} />
    </ReactFlowProvider>
  );
}

export { documentToBeatFlow };