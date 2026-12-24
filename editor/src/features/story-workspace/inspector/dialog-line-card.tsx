import { useEffect, useId, useRef } from "react";

import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type DialogLineCardProps = {
  order: number;
  nodeId: string;
  text: string;
  expanded: boolean;
  onToggle: () => void;
  onTextChange: (text: string) => void;
  /** When true, focuses the line textarea (validation drawer / one-shot focus). */
  requestTextareaFocus?: boolean;
};

export function DialogLineCard({
  order,
  nodeId,
  text,
  expanded,
  onToggle,
  onTextChange,
  requestTextareaFocus = false,
}: DialogLineCardProps) {
  const textareaId = useId();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (expanded && requestTextareaFocus) {
      textareaRef.current?.focus();
    }
  }, [expanded, requestTextareaFocus]);
  const summary =
    text.trim().length > 0 ? text.trim().slice(0, 80) : "Empty line — add text";

  return (
    <div
      className={cn(
        "rounded-md border bg-card shadow-sm",
        expanded ? "border-primary/40" : "border-border",
      )}
      data-dialog-node-id={nodeId}
    >
      <button
        type="button"
        className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm"
        aria-expanded={expanded}
        onClick={onToggle}
      >
        <span className="text-xs font-medium text-muted-foreground">{order}</span>
        <span className="flex-1 font-medium">Dialog line</span>
        {!expanded ? (
          <span className="truncate text-xs text-muted-foreground">{summary}</span>
        ) : null}
      </button>
      {expanded ? (
        <div className="space-y-3 border-t px-3 pb-3 pt-2">
          <p className="text-xs text-muted-foreground">
            Narrator (no speaker) — speaker picker ships in a later pass.
          </p>
          <div className="space-y-1">
            <Label htmlFor={textareaId}>Line text</Label>
            <textarea
              ref={textareaRef}
              id={textareaId}
              rows={3}
              className="min-h-[5rem] w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={text}
              onChange={(event) => onTextChange(event.target.value)}
              aria-label={`Dialog line ${order} text`}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}