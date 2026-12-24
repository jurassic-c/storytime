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

import type { EntityAttributeDefinition } from "../story-graph-mutations.js";
import {
  type EntityAttributeFieldKind,
  validateNewAttributeMachineName,
} from "./definition-validation.js";
import { snakeCaseFromLabel } from "./snake-case.js";
import type { AttributeValueType } from "./attribute-value-field.js";

const ADD_COPY: Record<
  EntityAttributeFieldKind,
  { title: string; scope: string; pathExample: string }
> = {
  story: {
    title: "Add story field",
    scope: "Applies to this story document in",
    pathExample: "story.difficulty_label",
  },
  act: {
    title: "Add act field",
    scope: "Applies to every act in",
    pathExample: "acts.<id>.chapter_index",
  },
  scene: {
    title: "Add scene field",
    scope: "Applies to every scene in",
    pathExample: "scenes.<id>.tension_level",
  },
  beat: {
    title: "Add beat field",
    scope: "Applies to every beat in",
    pathExample: "beats.<id>.mood",
  },
  character: {
    title: "Add character field",
    scope: "Applies to every character in",
    pathExample: "characters.<id>.resolve",
  },
  location: {
    title: "Add location field",
    scope: "Applies to every location in",
    pathExample: "locations.<id>.capacity",
  },
};

type AddTypeFieldDialogProps = {
  open: boolean;
  storyTitle: string;
  entityKind?: EntityAttributeFieldKind;
  existingMachineNames: string[];
  onOpenChange: (open: boolean) => void;
  onAdd: (definition: EntityAttributeDefinition) => void;
};

export function AddTypeFieldDialog({
  open,
  storyTitle,
  entityKind = "scene",
  existingMachineNames,
  onOpenChange,
  onAdd,
}: AddTypeFieldDialogProps) {
  const copy = ADD_COPY[entityKind];
  const [label, setLabel] = useState("");
  const [machineName, setMachineName] = useState("");
  const [machineTouched, setMachineTouched] = useState(false);
  const [valueType, setValueType] = useState<AttributeValueType>("string");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setLabel("");
      setMachineName("");
      setMachineTouched(false);
      setValueType("string");
      setError(null);
    }
  }, [open]);

  useEffect(() => {
    if (!machineTouched) {
      setMachineName(snakeCaseFromLabel(label));
    }
  }, [label, machineTouched]);

  const handleSubmit = () => {
    const trimmedLabel = label.trim();
    if (!trimmedLabel.length) {
      setError("Label is required.");
      return;
    }
    const validation = validateNewAttributeMachineName(
      entityKind,
      machineName,
      existingMachineNames,
    );
    if (!validation.ok) {
      setError(validation.message);
      return;
    }
    onAdd({
      label: trimmedLabel,
      machineName: machineName.trim(),
      valueType,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby="add-scene-field-scope">
        <DialogHeader>
          <DialogTitle>{copy.title}</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <DialogDescription id="add-scene-field-scope" className="text-muted-foreground">
            {copy.scope} {storyTitle}. Authors set values per {entityKind} in Attributes.
          </DialogDescription>
          <div className="space-y-2">
            <Label htmlFor="add-scene-field-label">Label</Label>
            <Input
              id="add-scene-field-label"
              type="text"
              className="h-10"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="add-scene-field-machine">Machine name</Label>
            <Input
              id="add-scene-field-machine"
              type="text"
              spellCheck={false}
              className="h-10 font-mono"
              value={machineName}
              onChange={(event) => {
                setMachineTouched(true);
                setMachineName(event.target.value);
              }}
            />
            <p className="text-xs text-muted-foreground">
              Lowercase snake_case. Used in export paths, e.g.{" "}
              <code className="text-xs">{copy.pathExample}</code>.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="add-scene-field-type">Value type</Label>
            <select
              id="add-scene-field-type"
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={valueType}
              onChange={(event) => setValueType(event.target.value as AttributeValueType)}
            >
              <option value="string">String</option>
              <option value="integer">Integer</option>
              <option value="number">Number</option>
              <option value="boolean">Boolean</option>
            </select>
          </div>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" onClick={handleSubmit}>
            Add field
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}