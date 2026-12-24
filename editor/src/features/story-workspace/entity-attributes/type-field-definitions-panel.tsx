import {
  actHasDefinitionReference,
  beatHasDefinitionReference,
  characterHasDefinitionReference,
  isActDefinitionInUse,
  isBeatDefinitionInUse,
  isCharacterDefinitionInUse,
  isLocationDefinitionInUse,
  isSceneDefinitionInUse,
  locationHasDefinitionReference,
  isStoryDefinitionInUse,
  sceneHasDefinitionReference,
  storyHasDefinitionReference,
  type StoryDocument,
} from "@storytime/schema";
import { useState } from "react";

import { Button } from "@/components/ui/button";

import type { EntityAttributeDefinition } from "../story-graph-mutations.js";
import type { EntityAttributeFieldKind } from "./definition-validation.js";
import { AddTypeFieldDialog } from "./add-type-field-dialog.js";
import { DefinitionRemoveBlockedDialog } from "./definition-remove-blocked-dialog.js";
import { EditTypeFieldDialog } from "./edit-type-field-dialog.js";

const PANEL_COPY: Record<
  EntityAttributeFieldKind,
  {
    help: string;
    addButton: string;
    manageButton: string;
    expander: string;
  }
> = {
  story: {
    help: "Custom fields you add here apply to this story document (single instance).",
    addButton: "Add story field",
    manageButton: "Manage story fields…",
    expander: "Story fields",
  },
  act: {
    help: "Custom fields you add here appear on every act in this story.",
    addButton: "Add act field",
    manageButton: "Manage act fields…",
    expander: "Act fields for all acts",
  },
  scene: {
    help: "Custom fields you add here appear on every scene in this story.",
    addButton: "Add scene field",
    manageButton: "Manage scene fields…",
    expander: "Scene fields for all scenes",
  },
  beat: {
    help: "Custom fields you add here appear on every beat in this story.",
    addButton: "Add beat field",
    manageButton: "Manage beat fields…",
    expander: "Beat fields for all beats",
  },
  character: {
    help: "Custom fields you add here appear on every character in this story.",
    addButton: "Add character field",
    manageButton: "Manage character fields…",
    expander: "Character fields for all characters",
  },
  location: {
    help: "Custom fields you add here appear on every location in this story.",
    addButton: "Add location field",
    manageButton: "Manage location fields…",
    expander: "Location fields for all locations",
  },
};

type TypeFieldDefinitionsPanelProps = {
  storyTitle: string;
  document: StoryDocument;
  definitions: EntityAttributeDefinition[];
  entityKind?: EntityAttributeFieldKind;
  compactActions?: boolean;
  onAdd: (definition: EntityAttributeDefinition) => void;
  onUpdate: (machineName: string, patch: Partial<EntityAttributeDefinition>) => void;
  onRemove: (machineName: string) => void;
};

export function TypeFieldDefinitionsPanel({
  storyTitle,
  document,
  definitions,
  entityKind = "scene",
  compactActions = false,
  onAdd,
  onUpdate,
  onRemove,
}: TypeFieldDefinitionsPanelProps) {
  const copy = PANEL_COPY[entityKind];
  const definitionInUse =
    entityKind === "story"
      ? isStoryDefinitionInUse
      : entityKind === "act"
        ? isActDefinitionInUse
        : entityKind === "beat"
          ? isBeatDefinitionInUse
          : entityKind === "character"
            ? isCharacterDefinitionInUse
            : entityKind === "location"
              ? isLocationDefinitionInUse
              : isSceneDefinitionInUse;
  const hasDefinitionReference =
    entityKind === "story"
      ? storyHasDefinitionReference
      : entityKind === "act"
        ? actHasDefinitionReference
        : entityKind === "beat"
          ? beatHasDefinitionReference
          : entityKind === "character"
            ? characterHasDefinitionReference
            : entityKind === "location"
              ? locationHasDefinitionReference
              : sceneHasDefinitionReference;
  const [addOpen, setAddOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [editing, setEditing] = useState<EntityAttributeDefinition | null>(null);
  const [removeBlocked, setRemoveBlocked] = useState<EntityAttributeDefinition | null>(null);

  const requestRemove = (definition: EntityAttributeDefinition) => {
    if (hasDefinitionReference(document, definition.machineName)) {
      setRemoveBlocked(definition);
      return;
    }
    onRemove(definition.machineName);
  };

  const machineNames = definitions.map((item) => item.machineName);

  const list = (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">{copy.help}</p>
      <ul className="space-y-2">
        {definitions.map((definition) => (
          <li
            key={definition.machineName}
            className="flex items-start justify-between gap-2 rounded-md border border-border px-3 py-2"
          >
            <div>
              <div className="text-sm font-medium">{definition.label}</div>
              <code className="text-xs text-muted-foreground">{definition.machineName}</code>
              <div className="text-xs capitalize text-muted-foreground">{definition.valueType}</div>
            </div>
            {!compactActions ? (
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  className="text-xs font-medium text-primary underline-offset-4 hover:underline"
                  onClick={() => setEditing(definition)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="text-xs font-medium text-destructive underline-offset-4 hover:underline"
                  onClick={() => requestRemove(definition)}
                >
                  Remove
                </button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="min-h-11 w-full"
        onClick={() => setAddOpen(true)}
      >
        {copy.addButton}
      </Button>
      {compactActions ? (
        <div className="flex flex-col gap-2">
          {definitions.map((definition) => (
            <div key={definition.machineName} className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-11 flex-1"
                onClick={() => setEditing(definition)}
              >
                Edit {definition.label}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-11 flex-1"
                onClick={() => requestRemove(definition)}
              >
                Remove {definition.label}
              </Button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );

  return (
    <>
      {compactActions ? (
        <>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 w-full"
            onClick={() => setManageOpen(true)}
          >
            {copy.manageButton}
          </Button>
          {manageOpen ? (
            <div className="mt-4 rounded-md border border-border p-3">{list}</div>
          ) : null}
        </>
      ) : (
        <details className="group mt-4" open>
          <summary className="cursor-pointer text-sm font-medium">
            {copy.expander}
          </summary>
          <div className="mt-3">{list}</div>
        </details>
      )}
      <AddTypeFieldDialog
        open={addOpen}
        storyTitle={storyTitle}
        entityKind={entityKind}
        existingMachineNames={machineNames}
        onOpenChange={setAddOpen}
        onAdd={onAdd}
      />
      <EditTypeFieldDialog
        open={editing != null}
        definition={editing}
        machineNameLocked={
          editing != null ? definitionInUse(document, editing.machineName) : true
        }
        existingMachineNames={machineNames}
        onOpenChange={(open) => {
          if (!open) {
            setEditing(null);
          }
        }}
        onSave={onUpdate}
      />
      <DefinitionRemoveBlockedDialog
        open={removeBlocked != null}
        label={removeBlocked?.label ?? ""}
        machineName={removeBlocked?.machineName ?? ""}
        onOpenChange={(open) => {
          if (!open) {
            setRemoveBlocked(null);
          }
        }}
      />
    </>
  );
}