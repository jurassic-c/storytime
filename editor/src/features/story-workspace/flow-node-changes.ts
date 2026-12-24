import { applyNodeChanges, type Node, type NodeChange } from "@xyflow/react";

export function applyFlowNodeChanges(nodes: Node[], changes: NodeChange[]): Node[] {
  return applyNodeChanges(changes, nodes);
}