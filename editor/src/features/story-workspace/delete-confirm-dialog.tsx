import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type DeleteConfirmKind = "scene" | "beat";

type DeleteConfirmDialogProps = {
  open: boolean;
  kind: DeleteConfirmKind;
  body: string;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  returnFocusRef?: React.RefObject<HTMLElement | null>;
};

const TITLE: Record<DeleteConfirmKind, string> = {
  scene: "Delete scene?",
  beat: "Delete beat?",
};

const CONFIRM_LABEL: Record<DeleteConfirmKind, string> = {
  scene: "Delete scene",
  beat: "Delete beat",
};

export function DeleteConfirmDialog({
  open,
  kind,
  body,
  onOpenChange,
  onConfirm,
  returnFocusRef,
}: DeleteConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      cancelRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  const handleOpenChange = (nextOpen: boolean) => {
    onOpenChange(nextOpen);
    if (!nextOpen) {
      window.requestAnimationFrame(() => {
        returnFocusRef?.current?.focus();
      });
    }
  };

  if (!open) {
    return null;
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent data-testid="delete-confirm-dialog" className="gap-0 p-0">
        <DialogHeader>
          <DialogTitle className="break-words">{TITLE[kind]}</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <DialogDescription className="break-words text-sm text-foreground">
            {body}
          </DialogDescription>
        </DialogBody>
        <DialogFooter className="flex-col items-stretch border-t-0 sm:flex-col sm:items-stretch">
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Button
              ref={cancelRef}
              type="button"
              variant="secondary"
              className="min-h-11 w-full sm:w-auto"
              data-testid="delete-cancel"
              onClick={() => handleOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="min-h-11 w-full border border-destructive/40 text-secondary-foreground sm:w-auto"
              data-testid="delete-confirm"
              onClick={() => {
                onConfirm();
              }}
            >
              {CONFIRM_LABEL[kind]}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}