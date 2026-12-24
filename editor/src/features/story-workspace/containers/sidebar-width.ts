import type { ContainerColumnWidthVariant } from "./container-column.js";

export const SIDEBAR_WIDTH_STORAGE_KEY = {
  left: "storytime.editor.sidebar.width.left",
  right: "storytime.editor.sidebar.width.right",
} as const;

export const SIDEBAR_RESIZE_HANDLE_WIDTH_PX = 8;
export const SIDEBAR_KEYBOARD_STEP_PX = 8;
export const CENTER_MIN_PX = remToPx(20);

export function remToPx(rem: number): number {
  return Math.round(rem * 16);
}

type WidthClamp = {
  min: number;
  default: number;
  maxRem: number;
  maxShellPercent?: number;
};

export const SIDEBAR_WIDTH_CLAMP: Record<ContainerColumnWidthVariant, WidthClamp> =
  {
    "helper-only": {
      min: remToPx(10),
      default: remToPx(11),
      maxRem: 14,
    },
    fields: {
      min: remToPx(16),
      default: remToPx(17),
      maxRem: 22,
      maxShellPercent: 0.35,
    },
    reactions: {
      min: remToPx(16),
      default: remToPx(18),
      maxRem: 22,
      maxShellPercent: 0.35,
    },
  };

export function maxSidebarWidthPx(
  variant: ContainerColumnWidthVariant,
  shellInnerWidthPx: number,
): number {
  const config = SIDEBAR_WIDTH_CLAMP[variant];
  const maxFromRem = remToPx(config.maxRem);
  if (config.maxShellPercent && shellInnerWidthPx > 0) {
    return Math.min(
      maxFromRem,
      Math.floor(shellInnerWidthPx * config.maxShellPercent),
    );
  }
  return maxFromRem;
}

function handleChromePx(resizeHandleCount: number): number {
  return resizeHandleCount * SIDEBAR_RESIZE_HANDLE_WIDTH_PX;
}

export function clampLeftSidebarWidth(
  requestedPx: number,
  variant: ContainerColumnWidthVariant,
  shellInnerWidthPx: number,
  rightWidthPx: number,
  resizeHandleCount: number,
): number {
  const { min } = SIDEBAR_WIDTH_CLAMP[variant];
  const variantMax = maxSidebarWidthPx(variant, shellInnerWidthPx);
  const centerFloorMax =
    shellInnerWidthPx -
    rightWidthPx -
    handleChromePx(resizeHandleCount) -
    CENTER_MIN_PX;
  const max = Math.min(variantMax, centerFloorMax);
  const effectiveMax = Math.max(min, max);
  return Math.min(Math.max(requestedPx, min), effectiveMax);
}

export function clampRightSidebarWidth(
  requestedPx: number,
  variant: ContainerColumnWidthVariant,
  shellInnerWidthPx: number,
  leftWidthPx: number,
  resizeHandleCount: number,
): number {
  const { min } = SIDEBAR_WIDTH_CLAMP[variant];
  const variantMax = maxSidebarWidthPx(variant, shellInnerWidthPx);
  const centerFloorMax =
    shellInnerWidthPx -
    leftWidthPx -
    handleChromePx(resizeHandleCount) -
    CENTER_MIN_PX;
  const max = Math.min(variantMax, centerFloorMax);
  const effectiveMax = Math.max(min, max);
  return Math.min(Math.max(requestedPx, min), effectiveMax);
}

export function parseStoredSidebarWidth(
  raw: string | null,
  variant: ContainerColumnWidthVariant,
): number | null {
  if (raw === null || raw.trim() === "") {
    return null;
  }
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }
  const { min } = SIDEBAR_WIDTH_CLAMP[variant];
  const variantMax = remToPx(SIDEBAR_WIDTH_CLAMP[variant].maxRem);
  if (parsed < min || parsed > variantMax) {
    return null;
  }
  return parsed;
}

export function readSidebarWidthFromStorage(
  side: "left" | "right",
  variant: ContainerColumnWidthVariant,
): number | null {
  if (typeof localStorage === "undefined") {
    return null;
  }
  const key = SIDEBAR_WIDTH_STORAGE_KEY[side];
  return parseStoredSidebarWidth(localStorage.getItem(key), variant);
}

export function writeSidebarWidthToStorage(
  side: "left" | "right",
  widthPx: number,
): void {
  if (typeof localStorage === "undefined") {
    return;
  }
  localStorage.setItem(
    SIDEBAR_WIDTH_STORAGE_KEY[side],
    String(Math.round(widthPx)),
  );
}