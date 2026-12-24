import { ENTITY_ID_PATTERN } from "@storytime/schema";
import { useEffect, useState } from "react";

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

import { sceneDisplayName } from "../entity-display-name.js";
import { snakeCaseFromLabel } from "../entity-attributes/snake-case.js";

export const DUPLICATE_CHARACTER_ID_MESSAGE =
  "That character ID is already used in this story.";

type CreateCharacterDialogProps = {
  open: boolean;
  storyTitle: string;
  sceneName: string;
  existingCharacterIds: string[];
  onOpenChange: (open: boolean) => void;
  onCreate: (input: { name: string; id: string; idOverride: boolean }) => void;
};

export function CreateCharacterDialog({
  open,
  storyTitle,
  sceneName,
  existingCharacterIds,
  onOpenChange,
  onCreate,
}: CreateCharacterDialogProps) {
  const [name, setName] = useState("");
  const [characterId, setCharacterId] = useState("");
  const [idTouched, setIdTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setName("");
      setCharacterId("");
      setIdTouched(false);
      setError(null);
    }
  }, [open]);

  useEffect(() => {
    if (!idTouched) {
      setCharacterId(snakeCaseFromLabel(name));
    }
  }, [name, idTouched]);

  const handleSubmit = () => {
    const trimmedName = name.trim();
    const trimmedId = characterId.trim();
    if (!trimmedId.length) {
      setError("Set a valid ID in snake_case.");
      return;
    }
    if (!ENTITY_ID_PATTERN.test(trimmedId)) {
      setError("Set a valid ID in snake_case.");
      return;
    }
    if (existingCharacterIds.includes(trimmedId)) {
      setError(DUPLICATE_CHARACTER_ID_MESSAGE);
      return;
    }
    onCreate({
      name: trimmedName,
      id: trimmedId,
      idOverride: idTouched,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby="create-character-scope"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>Create character</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <DialogDescription id="create-character-scope" className="text-muted-foreground">
            Adds the character to <strong>{storyTitle}</strong> and attaches them to{" "}
            <strong>{sceneName}</strong>.
          </DialogDescription>
          <div className="space-y-2">
            <Label htmlFor="create-character-name">Name</Label>
            <Input
              id="create-character-name"
              type="text"
              className="h-10"
              placeholder="e.g. Town guard"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Shown in the editor, dialog beats, and export.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="create-character-id">ID</Label>
            <Input
              id="create-character-id"
              type="text"
              spellCheck={false}
              className="h-10 font-mono"
              value={characterId}
              onChange={(event) => {
                setIdTouched(true);
                setCharacterId(event.target.value);
              }}
            />
            <p className="text-xs text-muted-foreground">
              Updates from Name until you edit ID yourself. Lowercase snake_case; unique in this
              story.
            </p>
          </div>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" onClick={handleSubmit}>
            Create character
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function createCharacterDialogSceneLabel(
  scene: { name?: string; title?: string; id: string } | undefined,
): string {
  return scene ? sceneDisplayName(scene) : "This scene";
}