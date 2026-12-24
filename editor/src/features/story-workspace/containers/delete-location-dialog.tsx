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

import { locationDisplayName, setDisplayName } from "../entity-display-name.js";
import type { LocationUsageEntry } from "../location-usage-index.js";
import type { StoryLocationRecord, StorySetRecord } from "../story-document-types.js";

type DeleteLocationDialogProps = {
  open: boolean;
  set: StorySetRecord;
  location: StoryLocationRecord;
  usages: LocationUsageEntry[];
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  returnFocusRef?: React.RefObject<HTMLElement | null>;
};

const USAGE_KIND_LABEL: Record<LocationUsageEntry["kind"], string> = {
  "presence-slot": "Presence / slot",
  "change-active-set-override": "Change active set override",
  "move-reaction": "Move reaction",
  "location-enter-listener": "Listens for enter",
  "move-step": "Move beat step",
  "live-set-location-listener": "Live Set location listener",
};

export function DeleteLocationDialog({
  open,
  set,
  location,
  usages,
  onOpenChange,
  onConfirm,
  returnFocusRef,
}: DeleteLocationDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const displayLocation = locationDisplayName(location);
  const displaySet = setDisplayName(set);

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

  const usageListId = "delete-location-usage-list";

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        data-testid="delete-location-dialog"
        className="gap-0 p-0"
        role="alertdialog"
        aria-describedby={`delete-location-desc ${usageListId}`}
      >
        <DialogHeader>
          <DialogTitle className="break-words">
            Delete &ldquo;{displayLocation}&rdquo;?
          </DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <DialogDescription id="delete-location-desc" className="text-sm text-foreground">
            This removes <strong>{displayLocation}</strong> (
            <code className="text-xs">{location.id}</code>) from set{" "}
            <strong>{displaySet}</strong>. Presence slots, cut overrides, and reactions that still
            point here will show as warnings until you fix them.
          </DialogDescription>
          <div>
            <p className="text-xs font-semibold text-muted-foreground" id={usageListId}>
              {usages.length === 0
                ? "No references found in this story"
                : `Still uses this location (${usages.length})`}
            </p>
            {usages.length > 0 ? (
              <ul
                className="mt-2 max-h-40 space-y-2 overflow-y-auto text-sm"
                aria-label={`Usages of ${displayLocation}`}
              >
                {usages.map((usage, index) => (
                  <li key={`${usage.kind}-${index}`} className="rounded-md border px-2 py-1.5">
                    <span className="text-xs font-medium text-muted-foreground">
                      {USAGE_KIND_LABEL[usage.kind]}
                    </span>
                    <p className="mt-0.5 text-foreground">{usage.summary}</p>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </DialogBody>
        <DialogFooter className="flex-col items-stretch border-t-0 sm:flex-col sm:items-stretch">
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Button
              ref={cancelRef}
              type="button"
              variant="secondary"
              className="min-h-11 w-full sm:w-auto"
              onClick={() => handleOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="min-h-11 w-full sm:w-auto"
              onClick={() => {
                onConfirm();
                handleOpenChange(false);
              }}
            >
              Delete location
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}