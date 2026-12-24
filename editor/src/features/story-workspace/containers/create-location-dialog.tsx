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

import { setDisplayName } from "../entity-display-name.js";
import { snakeCaseFromLabel } from "../entity-attributes/snake-case.js";

export const DUPLICATE_LOCATION_ID_MESSAGE =
  "That location ID is already used on this set.";

type CreateLocationDialogProps = {
  open: boolean;
  storyTitle: string;
  setName: string;
  setId: string;
  existingLocationIds: string[];
  onOpenChange: (open: boolean) => void;
  onCreate: (input: { name: string; id: string; idOverride: boolean }) => void;
};

export function CreateLocationDialog({
  open,
  storyTitle,
  setName,
  setId,
  existingLocationIds,
  onOpenChange,
  onCreate,
}: CreateLocationDialogProps) {
  const [name, setLocationName] = useState("");
  const [locationId, setLocationId] = useState("");
  const [idTouched, setIdTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setLocationName("");
      setLocationId("");
      setIdTouched(false);
      setError(null);
    }
  }, [open]);

  useEffect(() => {
    if (!idTouched) {
      setLocationId(snakeCaseFromLabel(name));
    }
  }, [name, idTouched]);

  const handleSubmit = () => {
    const trimmedName = name.trim();
    const trimmedId = locationId.trim();
    if (!trimmedId.length) {
      setError("Set a valid ID in snake_case.");
      return;
    }
    if (!ENTITY_ID_PATTERN.test(trimmedId)) {
      setError("Set a valid ID in snake_case.");
      return;
    }
    if (existingLocationIds.includes(trimmedId)) {
      setError(DUPLICATE_LOCATION_ID_MESSAGE);
      return;
    }
    onCreate({
      name: trimmedName,
      id: trimmedId,
      idOverride: idTouched,
    });
    onOpenChange(false);
  };

  const displaySetName = setName.trim().length ? setName.trim() : setId;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby="create-location-scope"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>Create location</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <DialogDescription id="create-location-scope" className="text-muted-foreground">
            Adds a location on set <strong>{displaySetName}</strong> (
            <span className="font-mono text-xs">{setId}</span>) in <strong>{storyTitle}</strong>.
          </DialogDescription>
          <div className="space-y-2">
            <Label htmlFor="create-location-name">Name</Label>
            <Input
              id="create-location-name"
              type="text"
              className="h-10"
              placeholder="e.g. Driver's seat"
              value={name}
              onChange={(event) => setLocationName(event.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Shown in placement pickers and export.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="create-location-id">ID</Label>
            <Input
              id="create-location-id"
              type="text"
              spellCheck={false}
              className="h-10 font-mono"
              value={locationId}
              onChange={(event) => {
                setIdTouched(true);
                setLocationId(event.target.value);
              }}
            />
            <p className="text-xs text-muted-foreground">
              Unique among locations on this set. Updates from Name until you edit ID yourself.
            </p>
          </div>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" onClick={handleSubmit}>
            Create location
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function createLocationDialogSetLabel(
  set: { name?: string; title?: string; id: string } | undefined,
): string {
  return set ? setDisplayName(set) : "This set";
}