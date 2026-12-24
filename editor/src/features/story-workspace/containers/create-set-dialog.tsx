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

const DUPLICATE_SET_ID_MESSAGE = "That set ID is already used in this story.";

type CreateSetDialogProps = {
  open: boolean;
  storyTitle: string;
  sceneName: string;
  existingSetIds: string[];
  onOpenChange: (open: boolean) => void;
  onCreate: (input: { name: string; id: string; idOverride: boolean }) => void;
};

export function CreateSetDialog({
  open,
  storyTitle,
  sceneName,
  existingSetIds,
  onOpenChange,
  onCreate,
}: CreateSetDialogProps) {
  const [name, setName] = useState("");
  const [setId, setSetId] = useState("");
  const [idTouched, setIdTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setName("");
      setSetId("");
      setIdTouched(false);
      setError(null);
    }
  }, [open]);

  useEffect(() => {
    if (!idTouched) {
      setSetId(snakeCaseFromLabel(name));
    }
  }, [name, idTouched]);

  const handleSubmit = () => {
    const trimmedName = name.trim();
    const trimmedId = setId.trim();
    if (!trimmedId.length) {
      setError("Set a valid ID in snake_case.");
      return;
    }
    if (!ENTITY_ID_PATTERN.test(trimmedId)) {
      setError("Set a valid ID in snake_case.");
      return;
    }
    if (existingSetIds.includes(trimmedId)) {
      setError(DUPLICATE_SET_ID_MESSAGE);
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
        aria-describedby="create-set-scope"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>Create set</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <DialogDescription id="create-set-scope" className="text-muted-foreground">
            Adds the set to <strong>{storyTitle}</strong> and attaches it to{" "}
            <strong>{sceneName}</strong>.
          </DialogDescription>
          <div className="space-y-2">
            <Label htmlFor="create-set-name">Name</Label>
            <Input
              id="create-set-name"
              type="text"
              className="h-10"
              placeholder="e.g. Tavern floor"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Shown in the editor and export. The Story Player may use it later for stage chrome.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="create-set-id">ID</Label>
            <Input
              id="create-set-id"
              type="text"
              spellCheck={false}
              className="h-10 font-mono"
              value={setId}
              onChange={(event) => {
                setIdTouched(true);
                setSetId(event.target.value);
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
            Create set
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function createSetDialogSceneLabel(
  scene: { name?: string; title?: string; id: string } | undefined,
): string {
  return scene ? sceneDisplayName(scene) : "This scene";
}
