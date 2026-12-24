import { Handle, Position, type NodeProps } from "@xyflow/react";

type FlowNodeData = {
  label: string;
  kind: "act" | "scene";
  isStoryEntry?: boolean;
};

export function ActFlowNode({ data }: NodeProps) {
  const nodeData = data as FlowNodeData;
  return (
    <div className="min-w-[9rem] rounded-md border bg-card px-3 py-2 shadow-sm">
      <p className="text-[0.65rem] font-medium uppercase tracking-wide text-muted-foreground">
        Act
      </p>
      <p className="font-semibold">{nodeData.label}</p>
      <Handle type="source" position={Position.Right} className="!bg-primary" />
    </div>
  );
}

export function SceneFlowNode({ data, selected }: NodeProps) {
  const nodeData = data as FlowNodeData;
  return (
    <div
      className={`min-w-[10rem] rounded-md border bg-card px-3 py-2 shadow-sm ${
        selected ? "ring-2 ring-primary" : ""
      }`}
    >
      <Handle type="target" position={Position.Left} className="!bg-primary" />
      <p className="text-[0.65rem] font-medium uppercase tracking-wide text-muted-foreground">
        Scene
      </p>
      <p className="font-medium">{nodeData.label}</p>
      {nodeData.isStoryEntry ? (
        <p className="mt-1 text-xs text-primary">Scene entry</p>
      ) : null}
    </div>
  );
}

export const actSceneNodeTypes = {
  act: ActFlowNode,
  scene: SceneFlowNode,
};