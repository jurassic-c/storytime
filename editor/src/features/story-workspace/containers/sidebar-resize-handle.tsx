import {
  useCallback,
  useRef,
  type KeyboardEvent,
  type PointerEvent,
} from "react";

import { SIDEBAR_KEYBOARD_STEP_PX } from "./sidebar-width.js";

type SidebarResizeHandleProps = {
  side: "left" | "right";
  valuePx: number;
  minPx: number;
  maxPx: number;
  controlsId: string;
  onChange: (nextPx: number) => void;
  onCommit: (nextPx: number) => void;
  className?: string;
};

export function SidebarResizeHandle({
  side,
  valuePx,
  minPx,
  maxPx,
  controlsId,
  onChange,
  onCommit,
  className = "",
}: SidebarResizeHandleProps) {
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startWidth: number;
  } | null>(null);

  const clamp = useCallback(
    (width: number) => Math.min(Math.max(width, minPx), maxPx),
    [minPx, maxPx],
  );

  const finishDrag = useCallback(
    (width: number) => {
      dragRef.current = null;
      document.body.style.userSelect = "";
      onCommit(clamp(width));
    },
    [clamp, onCommit],
  );

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (
      event.pointerType === "mouse" &&
      event.button !== 0 &&
      event.button !== undefined
    ) {
      return;
    }
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth: valuePx,
    };
    document.body.style.userSelect = "none";
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    if (!Number.isFinite(event.clientX)) {
      return;
    }
    const delta = event.clientX - drag.startX;
    const adjusted =
      side === "left" ? drag.startWidth + delta : drag.startWidth - delta;
    onChange(clamp(adjusted));
  };

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    event.currentTarget.releasePointerCapture(event.pointerId);
    if (!Number.isFinite(event.clientX)) {
      finishDrag(drag.startWidth);
      return;
    }
    const delta = event.clientX - drag.startX;
    const adjusted =
      side === "left" ? drag.startWidth + delta : drag.startWidth - delta;
    finishDrag(adjusted);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    let next = valuePx;
    if (event.key === "ArrowLeft") {
      next = side === "left" ? valuePx - SIDEBAR_KEYBOARD_STEP_PX : valuePx + SIDEBAR_KEYBOARD_STEP_PX;
    } else if (event.key === "ArrowRight") {
      next = side === "left" ? valuePx + SIDEBAR_KEYBOARD_STEP_PX : valuePx - SIDEBAR_KEYBOARD_STEP_PX;
    } else if (event.key === "Home") {
      next = minPx;
    } else if (event.key === "End") {
      next = maxPx;
    } else {
      return;
    }
    event.preventDefault();
    const clamped = clamp(next);
    onChange(clamped);
    onCommit(clamped);
  };

  const label =
    side === "left" ? "Resize left panel" : "Resize right panel";

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuemin={minPx}
      aria-valuemax={maxPx}
      aria-valuenow={valuePx}
      aria-controls={controlsId}
      tabIndex={0}
      title="Resize panel"
      data-testid={side === "left" ? "sidebar-resize-left" : "sidebar-resize-right"}
      className={`hidden shrink-0 cursor-col-resize border-border focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring lg:flex lg:items-stretch lg:justify-center ${side === "left" ? "border-r" : "border-l"} w-2 hover:bg-muted/80 active:bg-accent ${className}`.trim()}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
    />
  );
}