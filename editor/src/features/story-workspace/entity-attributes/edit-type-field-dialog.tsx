import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import type { EntityAttributeDefinition } from "../story-graph-mutations.js";
import { validateNewSceneMachineName } from "./definition-validation.js";
import type { AttributeValueType } from "./attribute-value-field.js";

type EditTypeFieldDialogProps = {
  open: boolean;
  definition: EntityAttributeDefinition | null;
  machineNameLocked?: boolean;
  existingMachineNames?: string[];
  onOpenChange: (open: boolean) => void;
  onSave: (machineName: string, patch: Partial<EntityAttributeDefinition>) => void;
};

export function EditTypeFieldDialog({
  open,
  definition,
  machineNameLocked = true,
  existingMachineNames = [],
  onOpenChange,
  onSave,
}: EditTypeFieldDialogProps) {
  const [label, setLabel] = useState("");
  const [machineName, setMachineName] = useState("");
  const [valueType, setValueType] = useState<AttributeValueType>("string");
  const [confirmLabelChange, setConfirmLabelChange] = useState(false);
  const [confirmTypeChange, setConfirmTypeChange] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (definition && open) {
      setLabel(definition.label);
      setMachineName(definition.machineName);
      setValueType(definition.valueType);
      setConfirmLabelChange(false);
      setConfirmTypeChange(false);
      setError(null);
    }
  }, [definition, open]);

  if (!definition) {
    return null;
  }

  const labelChanged = label.trim() !== definition.label;
  const valueTypeChanged = valueType !== definition.valueType;
  const machineNameChanged = machineName.trim() !== definition.machineName;

  const handleSubmit = () => {
    const trimmedLabel = label.trim();
    if (!trimmedLabel.length) {
      setError("Label is required.");
      return;
    }
    if (!machineNameLocked) {
      const namesForDuplicateCheck = existingMachineNames.filter(
        (name) => name !== definition.machineName,
      );
      const validation = validateNewSceneMachineName(machineName, namesForDuplicateCheck);
      if (!validation.ok) {
        setError(validation.message);
        return;
      }
    }
    if (labelChanged && !confirmLabelChange && !valueTypeChanged) {
      setConfirmLabelChange(true);
      return;
    }
    if (valueTypeChanged && !confirmTypeChange) {
      setConfirmTypeChange(true);
      return;
    }
    const patch: Partial<EntityAttributeDefinition> = {
      label: trimmedLabel,
      valueType,
    };
    if (!machineNameLocked && machineNameChanged) {
      patch.machineName = machineName.trim();
    }
    onSave(definition.machineName, patch);
    onOpenChange(false);
  };

  const confirmVisible = confirmLabelChange || confirmTypeChange;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit scene field</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="edit-scene-field-label">Label</Label>
            <Input
              id="edit-scene-field-label"
              type="text"
              className="h-10"
              value={label}
              onChange={(event) => {
                setLabel(event.target.value);
                setConfirmLabelChange(false);
                setConfirmTypeChange(false);
              }}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-scene-field-machine">Machine name</Label>
            <Input
              id="edit-scene-field-machine"
              type="text"
              spellCheck={false}
              disabled={machineNameLocked}
              className="h-10 font-mono disabled:bg-muted disabled:opacity-100"
              value={machineName}
              onChange={(event) => {
                setMachineName(event.target.value);
                setError(null);
              }}
            />
            {machineNameLocked ? (
              <p className="text-xs text-muted-foreground">
                Locked while any scene has a value or story content references this field.
              </p>
            ) : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-scene-field-type">Value type</Label>
            <select
              id="edit-scene-field-type"
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={valueType}
              onChange={(event) => {
                setValueType(event.target.value as AttributeValueType);
                setConfirmTypeChange(false);
              }}
            >
              <option value="string">String</option>
              <option value="integer">Integer</option>
              <option value="number">Number</option>
              <option value="boolean">Boolean</option>
            </select>
            <p className="text-xs text-muted-foreground">
              Changing type may clear incompatible values on scenes. You&apos;ll confirm before
              saving.
            </p>
          </div>
          {confirmLabelChange && !confirmTypeChange ? (
            <p className="text-sm text-muted-foreground">
              Save label change for this type-wide scene field?
            </p>
          ) : null}
          {confirmTypeChange ? (
            <p className="text-sm text-muted-foreground">
              Changing type may clear incompatible values on scenes. Existing values may need
              re-entry. Save anyway?
            </p>
          ) : null}
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" onClick={handleSubmit}>
            {confirmVisible ? "Confirm save" : "Save changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}