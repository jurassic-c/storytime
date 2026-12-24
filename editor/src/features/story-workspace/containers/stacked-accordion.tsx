import { useState, type ReactNode, type SyntheticEvent } from "react";

type StackedAccordionProps = {
  summary: ReactNode;
  children: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

export function StackedAccordion({
  summary,
  children,
  open: controlledOpen,
  onOpenChange,
}: StackedAccordionProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen ?? uncontrolledOpen;

  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) {
      setUncontrolledOpen(next);
    }
    onOpenChange?.(next);
  };

  return (
    <details
      className="border-t bg-background"
      open={open}
      onToggle={(event: SyntheticEvent<HTMLDetailsElement>) => {
        setOpen(event.currentTarget.open);
      }}
    >
      <summary className="cursor-pointer list-none px-4 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
        <span className="flex min-h-11 items-center">{summary}</span>
      </summary>
      {open ? <div className="border-t px-4 pb-4 pt-2">{children}</div> : null}
    </details>
  );
}