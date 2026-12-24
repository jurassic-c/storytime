/** @vitest-environment node */
import { describe, expect, it } from "vitest";

import { applyFlowNodeChanges } from "./flow-node-changes.js";

describe("flow-node-changes", () => {
  it("updates node position during drag via applyNodeChanges", () => {
    const nodes = [
      {
        id: "beat-1",
        type: "beat",
        position: { x: 0, y: 0 },
        data: { label: "Beat" },
      },
    ];

    const next = applyFlowNodeChanges(nodes, [
      {
        id: "beat-1",
        type: "position",
        position: { x: 120, y: 40 },
        dragging: true,
      },
    ]);

    expect(next[0]?.position).toEqual({ x: 120, y: 40 });
  });
});