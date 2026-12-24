import { render } from "@testing-library/react";
import { ReactFlow, ReactFlowProvider, type Node } from "@xyflow/react";
import { describe, expect, it } from "vitest";

import { BEAT_PATH_ANCHORS } from "./editor-layout.js";
import { beatNodeTypes } from "./beat-nodes.js";

function renderNode(node: Node) {
  return render(
    <ReactFlowProvider>
      <div style={{ width: 400, height: 400 }}>
        <ReactFlow nodes={[node]} nodeTypes={beatNodeTypes} fitView />
      </div>
    </ReactFlowProvider>,
  );
}

function handleIds(container: HTMLElement): string[] {
  return [...container.querySelectorAll(".react-flow__handle[data-handleid]")].map(
    (el) => el.getAttribute("data-handleid") ?? "",
  );
}

describe("beat-nodes handles", () => {
  it("renders eight anchors on each connectable beat node type", () => {
    const cases: Node[] = [
      {
        id: "beat-1",
        type: "beat",
        position: { x: 0, y: 0 },
        data: { label: "Narration", kind: "narration" },
      },
      {
        id: "cut-1",
        type: "changeActiveSet",
        position: { x: 0, y: 120 },
        data: { label: "Cut" },
      },
      {
        id: "move-1",
        type: "moveCharacter",
        position: { x: 0, y: 240 },
        data: { label: "Move" },
      },
      {
        id: "timer-1",
        type: "timer",
        position: { x: 200, y: 0 },
        data: { label: "Timer" },
      },
      {
        id: "live-1",
        type: "liveSet",
        position: { x: 200, y: 120 },
        data: { label: "Live" },
      },
      {
        id: "remote-1",
        type: "remoteEntry",
        position: { x: 200, y: 240 },
        data: { label: "Remote", sceneTitle: "Elsewhere" },
      },
    ];

    for (const node of cases) {
      const view = renderNode(node);
      const ids = handleIds(view.container);
      expect(ids).toHaveLength(8);
      expect(new Set(ids)).toEqual(new Set(BEAT_PATH_ANCHORS));
      view.unmount();
    }
  });

  it("does not allow starting a connection from remote entry handles", () => {
    const view = renderNode({
      id: "remote-1",
      type: "remoteEntry",
      position: { x: 0, y: 0 },
      data: { label: "Remote", sceneTitle: "Elsewhere" },
    });
  const handles = view.container.querySelectorAll(".react-flow__handle");
    for (const handle of handles) {
      expect(handle.classList.contains("connectablestart")).toBe(false);
    }
    view.unmount();
  });

  it("reveals only the selected-edge endpoint anchor when not selected", () => {
    const view = renderNode({
      id: "beat-1",
      type: "beat",
      position: { x: 0, y: 0 },
      selected: false,
      data: {
        label: "Narration",
        kind: "narration",
        visibleEndpointAnchors: ["s"],
      },
    });
    const handles = view.container.querySelectorAll(
      ".react-flow__handle[data-handleid]",
    );
    expect(handles).toHaveLength(8);
    for (const handle of handles) {
      const id = handle.getAttribute("data-handleid");
      const revealed = handle.getAttribute("data-revealed");
      const endpointOnly = handle.getAttribute("data-endpoint-only");
      if (id === "s") {
        expect(revealed).toBe("true");
        expect(endpointOnly).toBe("true");
      } else {
        expect(revealed).toBe("false");
      }
    }
    view.unmount();
  });
});