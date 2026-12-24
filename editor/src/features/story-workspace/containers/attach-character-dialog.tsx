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

import { setDisplayName } from "../entity-display-name.js";
import type { StoryCharacterRecord } from "../story-document-types.js";

function matchesSearch(character: StoryCharacterRecord, query: string): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized.length) {
    return true;
  }
  return (
    character.id.toLowerCase().includes(normalized) ||
    setDisplayName(character).toLowerCase().includes(normalized)
  );
}

type AttachCharacterDialogProps = {
  open: boolean;
  libraryCharacters: StoryCharacterRecord[];
  attachedCharacterIds: string[];
  onOpenChange: (open: boolean) => void;
  onAttach: (characterId: string) => void;
  onRequestCreateCharacter?: () => void;
};

export function AttachCharacterDialog({
  open,
  libraryCharacters,
  attachedCharacterIds,
  onOpenChange,
  onAttach,
  onRequestCreateCharacter,
}: AttachCharacterDialogProps) {
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const eligibleCharacters = useMemo(
    () => libraryCharacters.filter((character) => !attachedCharacterIds.includes(character.id)),
    [libraryCharacters, attachedCharacterIds],
  );

  const filteredCharacters = useMemo(
    () => eligibleCharacters.filter((character) => matchesSearch(character, search)),
    [eligibleCharacters, search],
  );

  useEffect(() => {
    if (!open) {
      setSearch("");
      setSelectedId(null);
    }
  }, [open]);

  useEffect(() => {
    if (selectedId && !eligibleCharacters.some((character) => character.id === selectedId)) {
      setSelectedId(null);
    }
  }, [eligibleCharacters, selectedId]);

  const libraryEmpty = libraryCharacters.length === 0;
  const allOnScene = !libraryEmpty && eligibleCharacters.length === 0;

  const handleAttach = () => {
    if (selectedId == null) {
      return;
    }
    onAttach(selectedId);
    onOpenChange(false);
  };

  const handleRequestCreate = () => {
    onOpenChange(false);
    onRequestCreateCharacter?.();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby="attach-character-help">
        <DialogHeader>
          <DialogTitle>Attach character to this scene</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <DialogDescription id="attach-character-help" className="text-muted-foreground">
            Choose a character from your story library. Characters already on this scene are not
            listed.
          </DialogDescription>
          {!libraryEmpty && !allOnScene ? (
            <div className="space-y-2">
              <Label htmlFor="attach-character-search">Search</Label>
              <Input
                id="attach-character-search"
                type="search"
                placeholder="Filter by name or ID"
                className="h-10"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
          ) : null}
          {libraryEmpty ? (
            <p className="rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground">
              <strong className="text-foreground">No characters in this story yet.</strong> Create a
              character first.
            </p>
          ) : allOnScene ? (
            <p className="rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground">
              <strong className="text-foreground">Every character is already on this scene.</strong>
            </p>
          ) : filteredCharacters.length === 0 ? (
            <p className="rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground">
              No characters match your search.
            </p>
          ) : (
            <ul
              className="max-h-60 space-y-1 overflow-y-auto rounded-md border border-border p-1"
              role="listbox"
              aria-label="Story characters"
            >
              {filteredCharacters.map((character) => {
                const isSelected = selectedId === character.id;
                const displayName = setDisplayName(character);
                return (
                  <li key={character.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      className={`flex w-full items-start gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-muted ${
                        isSelected ? "bg-muted" : ""
                      }`}
                      onClick={() => setSelectedId(character.id)}
                    >
                      <span className="mt-0.5 w-4 shrink-0 text-primary" aria-hidden="true">
                        {isSelected ? "✓" : ""}
                      </span>
                      <span className="min-w-0">
                        <span className="block font-medium">{displayName}</span>
                        <span className="block font-mono text-xs text-muted-foreground">
                          {character.id}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </DialogBody>
        <DialogFooter className={libraryEmpty ? "flex flex-wrap justify-end gap-2" : undefined}>
          {libraryEmpty ? (
            <Button type="button" variant="outline" onClick={handleRequestCreate}>
              Create character
            </Button>
          ) : null}
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" disabled={selectedId == null} onClick={handleAttach}>
            Attach character
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}