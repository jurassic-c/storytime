import { Handle, Position, useStore } from "@xyflow/react";

import { cn } from "@/lib/utils";

import {
  BEAT_PATH_ANCHORS,
  type BeatPathAnchor,
} from "./editor-layout.js";

export function beatPathAnchorToPosition(anchor: BeatPathAnchor): Position {
  switch (anchor) {
    case "n":
      return Position.Top;
    case "s":
      return Position.Bottom;
    case "e":
      return Position.Right;
    case "w":
      return Position.Left;
    case "ne":
    case "nw":
      return Position.Top;
    case "se":
    case "sw":
      return Position.Bottom;
    default:
      return Position.Right;
  }
}

export function beatPathAnchorHandleStyle(anchor: BeatPathAnchor): React.CSSProperties {
  switch (anchor) {
    case "n":
      return { left: "50%", top: 0, transform: "translate(-50%, -50%)" };
    case "s":
      return { left: "50%", bottom: 0, transform: "translate(-50%, 50%)" };
    case "e":
      return { right: 0, top: "50%", transform: "translate(50%, -50%)" };
    case "w":
      return { left: 0, top: "50%", transform: "translate(-50%, -50%)" };
    case "ne":
      return { left: "auto", right: 0, top: 0, transform: "translate(40%, -40%)" };
    case "nw":
      return { left: 0, top: 0, transform: "translate(-40%, -40%)" };
    case "se":
      return { left: "auto", right: 0, bottom: 0, transform: "translate(40%, 40%)" };
    case "sw":
      return { left: 0, bottom: 0, transform: "translate(-40%, 40%)" };
    default:
      return {};
  }
}

type BeatHandleRingProps = {
  selected?: boolean;
  targetOnly?: boolean;
  visibleEndpointAnchors?: BeatPathAnchor[];
  dotClassName?: string;
};

export function BeatHandleRing({
  selected = false,
  targetOnly = false,
  visibleEndpointAnchors = [],
  dotClassName = "before:bg-primary",
}: BeatHandleRingProps) {
  const connectionInProgress = useStore((state) => state.connection.inProgress);
  const endpointSet = new Set(visibleEndpointAnchors);
  const showAll = selected || connectionInProgress;

  return (
    <>
      {BEAT_PATH_ANCHORS.map((anchor) => {
        const isEndpointOnly =
          !showAll && endpointSet.has(anchor) && visibleEndpointAnchors.length > 0;
        const revealed = showAll || isEndpointOnly;
        const endpointDimmed = isEndpointOnly && !showAll;

        return (
          <Handle
            key={anchor}
            id={anchor}
            type="source"
            position={beatPathAnchorToPosition(anchor)}
            style={beatPathAnchorHandleStyle(anchor)}
            isConnectableStart={!targetOnly}
            aria-hidden
            data-revealed={revealed ? "true" : "false"}
            data-endpoint-only={endpointDimmed ? "true" : "false"}
            className={cn(
              "beat-path-anchor !border-none !bg-transparent",
              "!h-[var(--beat-anchor-hit)] !w-[var(--beat-anchor-hit)] !min-h-0 !min-w-0",
              "before:absolute before:left-1/2 before:top-1/2 before:h-2 before:w-2 before:-translate-x-1/2 before:-translate-y-1/2 before:rounded-full before:content-[''] before:ring-1 before:ring-background",
              dotClassName,
              "transition-opacity duration-150 motion-reduce:transition-none",
              "[@media(hover:hover)]:group-hover:opacity-70",
              revealed ? (endpointDimmed ? "opacity-60" : "opacity-100") : "opacity-0",
              "group-focus-within:opacity-100",
              "max-[1023px]:!h-[var(--beat-anchor-hit-coarse)] max-[1023px]:!w-[var(--beat-anchor-hit-coarse)]",
              "[@media(pointer:coarse)]:!h-[var(--beat-anchor-hit-coarse)] [@media(pointer:coarse)]:!w-[var(--beat-anchor-hit-coarse)]",
              "[@media(pointer:coarse)]:group-hover:opacity-0",
              selected && "[@media(pointer:coarse)]:opacity-100",
            )}
          />
        );
      })}
    </>
  );
}