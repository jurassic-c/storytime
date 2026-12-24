import { useEffect, useMemo, useState } from "react";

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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import type { StorySetRecord } from "../story-document-types.js";
import { setDisplayName } from "../entity-display-name.js";

function matchesSearch(set: StorySetRecord, query: string): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized.length) {
    return true;
  }
  return (
    set.id.toLowerCase().includes(normalized) ||
    setDisplayName(set).toLowerCase().includes(normalized)
  );
}

type AttachSetDialogProps = {
  open: boolean;
  librarySets: StorySetRecord[];
  attachedSetIds: string[];
  onOpenChange: (open: boolean) => void;
  onAttach: (setId: string) => void;
};

export function AttachSetDialog({
  open,
  librarySets,
  attachedSetIds,
  onOpenChange,
  onAttach,
}: AttachSetDialogProps) {
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const eligibleSets = useMemo(
    () => librarySets.filter((set) => !attachedSetIds.includes(set.id)),
    [librarySets, attachedSetIds],
  );

  const filteredSets = useMemo(
    () => eligibleSets.filter((set) => matchesSearch(set, search)),
    [eligibleSets, search],
  );

  useEffect(() => {
    if (!open) {
      setSearch("");
      setSelectedId(null);
    }
  }, [open]);

  useEffect(() => {
    if (selectedId && !eligibleSets.some((set) => set.id === selectedId)) {
      setSelectedId(null);
    }
  }, [eligibleSets, selectedId]);

  const libraryEmpty = librarySets.length === 0;
  const allOnScene = !libraryEmpty && eligibleSets.length === 0;

  const handleAttach = () => {
    if (selectedId == null) {
      return;
    }
    onAttach(selectedId);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby="attach-set-help">
        <DialogHeader>
          <DialogTitle>Attach set to this scene</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <DialogDescription id="attach-set-help" className="text-muted-foreground">
            Choose a set from your story library. Sets already on this scene are not listed.
          </DialogDescription>
          <div className="space-y-2">
            <Label htmlFor="attach-set-search">Search</Label>
            <Input
              id="attach-set-search"
              type="search"
              placeholder="Filter by name or ID"
              disabled={libraryEmpty}
              className="h-10"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          {libraryEmpty ? (
            <p className="rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground">
              No other sets in this story yet.
            </p>
          ) : allOnScene ? (
            <p className="rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground">
              Every story set is already on this scene.
            </p>
          ) : filteredSets.length === 0 ? (
            <p className="rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground">
              No sets match your search.
            </p>
          ) : (
            <ul
              className="max-h-60 space-y-1 overflow-y-auto rounded-md border border-border p-1"
              role="listbox"
              aria-label="Story sets"
            >
              {filteredSets.map((set) => {
                const isSelected = selectedId === set.id;
                return (
                  <li key={set.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      className={`flex w-full items-start gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-muted ${
                        isSelected ? "bg-muted" : ""
                      }`}
                      onClick={() => setSelectedId(set.id)}
                    >
                      <span className="mt-0.5 w-4 shrink-0 text-primary" aria-hidden="true">
                        {isSelected ? "✓" : ""}
                      </span>
                      <span className="min-w-0">
                        <span className="block font-medium">{setDisplayName(set)}</span>
                        <span className="block font-mono text-xs text-muted-foreground">{set.id}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" disabled={selectedId == null} onClick={handleAttach}>
            Attach set
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}