import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { useContainerStackLayout } from "@/hooks/use-container-stack-layout.js";

import {
  ContainerColumn,
  type ContainerColumnWidthVariant,
} from "./container-column.js";
import { SidebarResizeHandle } from "./sidebar-resize-handle.js";
import {
  clampLeftSidebarWidth,
  clampRightSidebarWidth,
  readSidebarWidthFromStorage,
  SIDEBAR_WIDTH_CLAMP,
  writeSidebarWidthToStorage,
} from "./sidebar-width.js";

export type EditorContainerMode = "story" | "scene" | "beat" | "set" | "character" | "location";

const MODE_ARIA_LABEL: Record<EditorContainerMode, string> = {
  story: "Story workspace",
  scene: "Scene workspace",
  beat: "Beat editor",
  set: "Set editor",
  character: "Character editor",
  location: "Location editor",
};

const LEFT_COLUMN_ID = "storytime-editor-sidebar-left";
const RIGHT_COLUMN_ID = "storytime-editor-sidebar-right";

type EditorContainerShellProps = {
  mode: EditorContainerMode;
  left: ReactNode;
  center: ReactNode;
  right: ReactNode;
  leftComplementaryLabel: string;
  rightComplementaryLabel: string;
  leftWidthVariant?: ContainerColumnWidthVariant;
  rightWidthVariant?: ContainerColumnWidthVariant;
  /** When true, skip resize chrome (stacked accordion layout). */
  stackLayout?: boolean;
  /** When false, render columns only (parent supplies the mode landmark). */
  exposeRegionLandmark?: boolean;
};

function defaultWidthFor(variant: ContainerColumnWidthVariant): number {
  return SIDEBAR_WIDTH_CLAMP[variant].default;
}

export function EditorContainerShell({
  mode,
  left,
  center,
  right,
  leftComplementaryLabel,
  rightComplementaryLabel,
  leftWidthVariant = "fields",
  rightWidthVariant = "fields",
  stackLayout = false,
  exposeRegionLandmark = true,
}: EditorContainerShellProps) {
  const viewportStackLayout = useContainerStackLayout();
  const resizable = !stackLayout && !viewportStackLayout;
  const shellRef = useRef<HTMLDivElement>(null);
  const [shellWidth, setShellWidth] = useState(1280);
  const leftId = useId();
  const rightId = useId();
  const resolvedLeftId = `${LEFT_COLUMN_ID}-${leftId}`;
  const resolvedRightId = `${RIGHT_COLUMN_ID}-${rightId}`;

  const [sidebarWidths, setSidebarWidths] = useState(() => ({
    left: defaultWidthFor(leftWidthVariant),
    right: defaultWidthFor(rightWidthVariant),
  }));
  const { left: leftWidth, right: rightWidth } = sidebarWidths;

  const setLeftWidth = useCallback((next: number | ((prev: number) => number)) => {
    setSidebarWidths((prev) => {
      const left = typeof next === "function" ? next(prev.left) : next;
      if (!Number.isFinite(left)) {
        return prev;
      }
      return { ...prev, left };
    });
  }, []);

  const setRightWidth = useCallback((next: number | ((prev: number) => number)) => {
    setSidebarWidths((prev) => {
      const right = typeof next === "function" ? next(prev.right) : next;
      if (!Number.isFinite(right)) {
        return prev;
      }
      return { ...prev, right };
    });
  }, []);

  const measureShell = useCallback(() => {
    const el = shellRef.current;
    if (!el) {
      return;
    }
    const width = el.getBoundingClientRect().width;
    if (width > 0) {
      setShellWidth(width);
    }
  }, []);

  useLayoutEffect(() => {
    measureShell();
    const el = shellRef.current;
    if (!el || typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(() => measureShell());
    observer.observe(el);
    return () => observer.disconnect();
  }, [measureShell]);

  useEffect(() => {
    if (!resizable) {
      return;
    }
    const storedLeft = readSidebarWidthFromStorage("left", leftWidthVariant);
    const storedRight = readSidebarWidthFromStorage("right", rightWidthVariant);
    const leftDefault = storedLeft ?? defaultWidthFor(leftWidthVariant);
    const rightDefault = storedRight ?? defaultWidthFor(rightWidthVariant);
    setSidebarWidths({ left: leftDefault, right: rightDefault });
  }, [resizable, leftWidthVariant, rightWidthVariant]);

  useEffect(() => {
    if (!resizable) {
      return;
    }
    const handleCount = 2;
    setSidebarWidths((current) => {
      const left = clampLeftSidebarWidth(
        current.left,
        leftWidthVariant,
        shellWidth,
        current.right,
        handleCount,
      );
      const right = clampRightSidebarWidth(
        current.right,
        rightWidthVariant,
        shellWidth,
        left,
        handleCount,
      );
      if (left === current.left && right === current.right) {
        return current;
      }
      return { left, right };
    });
  }, [resizable, leftWidthVariant, rightWidthVariant, shellWidth]);

  const handleCount = resizable ? 2 : 0;
  const leftMin = SIDEBAR_WIDTH_CLAMP[leftWidthVariant].min;
  const rightMin = SIDEBAR_WIDTH_CLAMP[rightWidthVariant].min;
  const leftMax = clampLeftSidebarWidth(
    Number.MAX_SAFE_INTEGER,
    leftWidthVariant,
    shellWidth,
    rightWidth,
    handleCount,
  );
  const rightMax = clampRightSidebarWidth(
    Number.MAX_SAFE_INTEGER,
    rightWidthVariant,
    shellWidth,
    leftWidth,
    handleCount,
  );

  const commitLeft = useCallback(
    (next: number) => {
      const clamped = clampLeftSidebarWidth(
        next,
        leftWidthVariant,
        shellWidth,
        rightWidth,
        handleCount,
      );
      setLeftWidth(clamped);
      writeSidebarWidthToStorage("left", clamped);
    },
    [handleCount, leftWidthVariant, rightWidth, shellWidth],
  );

  const commitRight = useCallback(
    (next: number) => {
      const clamped = clampRightSidebarWidth(
        next,
        rightWidthVariant,
        shellWidth,
        leftWidth,
        handleCount,
      );
      setRightWidth(clamped);
      writeSidebarWidthToStorage("right", clamped);
    },
    [handleCount, leftWidth, rightWidthVariant, shellWidth],
  );

  return (
    <div
      ref={shellRef}
      className="flex min-h-0 min-w-0 flex-1"
      {...(exposeRegionLandmark
        ? { role: "region" as const, "aria-label": MODE_ARIA_LABEL[mode] }
        : {})}
    >
      <ContainerColumn
        slot="left"
        complementaryLabel={leftComplementaryLabel}
        widthVariant={leftWidthVariant}
        pixelWidth={leftWidth}
        columnId={resolvedLeftId}
        resizableDesktop={resizable}
      >
        {left}
      </ContainerColumn>
      {resizable ? (
        <SidebarResizeHandle
          side="left"
          valuePx={leftWidth}
          minPx={leftMin}
          maxPx={leftMax}
          controlsId={resolvedLeftId}
          onChange={setLeftWidth}
          onCommit={commitLeft}
        />
      ) : null}
      <ContainerColumn slot="center">{center}</ContainerColumn>
      {resizable ? (
        <SidebarResizeHandle
          side="right"
          valuePx={rightWidth}
          minPx={rightMin}
          maxPx={rightMax}
          controlsId={resolvedRightId}
          onChange={setRightWidth}
          onCommit={commitRight}
        />
      ) : null}
      <ContainerColumn
        slot="right"
        complementaryLabel={rightComplementaryLabel}
        widthVariant={rightWidthVariant}
        pixelWidth={rightWidth}
        columnId={resolvedRightId}
        resizableDesktop={resizable}
      >
        {right}
      </ContainerColumn>
    </div>
  );
}