import type { ReactNode } from "react";

type ContainerColumnSlot = "left" | "center" | "right";
export type ContainerColumnWidthVariant =
  | "fields"
  | "helper-only"
  | "reactions";

type ContainerColumnProps = {
  slot: ContainerColumnSlot;
  complementaryLabel?: string;
  widthVariant?: ContainerColumnWidthVariant;
  /** Desktop complementary width in px when resizable shell is active. */
  pixelWidth?: number;
  columnId?: string;
  resizableDesktop?: boolean;
  children: ReactNode;
  className?: string;
};

export function ContainerColumn({
  slot,
  complementaryLabel,
  widthVariant = "fields",
  pixelWidth,
  columnId,
  resizableDesktop = false,
  children,
  className = "",
}: ContainerColumnProps) {
  const borderClass =
    slot === "left"
      ? resizableDesktop
        ? ""
        : "border-r"
      : slot === "right"
        ? resizableDesktop
          ? ""
          : "border-l"
        : "";
  const sideWidthClass =
    widthVariant === "helper-only"
      ? "hidden w-40 shrink-0 xl:w-44 lg:flex lg:flex-col"
      : widthVariant === "reactions"
        ? "hidden w-64 shrink-0 xl:w-72 lg:flex lg:flex-col"
        : "hidden w-48 shrink-0 xl:w-52 lg:flex lg:flex-col";
  const resizableSideClass =
    "hidden shrink-0 lg:flex lg:flex-col";
  const widthClass =
    slot === "center"
      ? "min-w-0 flex-1"
      : resizableDesktop && pixelWidth !== undefined
        ? resizableSideClass
        : sideWidthClass;

  if (slot === "center") {
    return (
      <div
        className={`flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto ${className}`.trim()}
      >
        {children}
      </div>
    );
  }

  const style =
    resizableDesktop && pixelWidth !== undefined
      ? { width: pixelWidth }
      : undefined;

  return (
    <aside
      id={columnId}
      role="complementary"
      style={style}
      className={`${widthClass} ${borderClass} min-h-0 overflow-y-auto ${className}`.trim()}
      aria-label={complementaryLabel}
    >
      {children}
    </aside>
  );
}