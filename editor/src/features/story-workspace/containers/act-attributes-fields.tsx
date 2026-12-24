import { useMemo, useState } from "react";

import type { StoryGraphDocument } from "../story-document-types.js";
import { AttributeValueField } from "../entity-attributes/attribute-value-field.js";
import { EntityAttributesGroup } from "../entity-attributes/entity-attributes-group.js";
import { TypeFieldDefinitionsPanel } from "../entity-attributes/type-field-definitions-panel.js";
import {
  addActAttributeDefinition,
  removeActAttributeDefinition,
  resetActIdFromName,
  setActAttributeValue,
  setActMachineId,
  setActName,
  updateActAttributeDefinitionWithTypeChange,
  type EntityAttributeDefinition,
} from "../story-graph-mutations.js";
import { ContainerGroup } from "./container-group.js";

type ActAttributesFieldsProps = {
  document: StoryGraphDocument;
  actId: string;
  onDocumentChange: (next: StoryGraphDocument) => void;
  onSelectedActIdChange?: (actId: string) => void;
  stackLayout?: boolean;
};

export function ActAttributesFields({
  document,
  actId,
  onDocumentChange,
  onSelectedActIdChange,
  stackLayout = false,
}: ActAttributesFieldsProps) {
  const act = document.acts.find((item) => item.id === actId);
  const [integerErrors, setIntegerErrors] = useState<Record<string, string | null>>({});

  const definitions = useMemo(
    () => (document.entityAttributeDefinitions?.act ?? []) as EntityAttributeDefinition[],
    [document.entityAttributeDefinitions?.act],
  );

  if (!act) {
    return null;
  }

  const idOverride = act.identity?.idOverride ?? false;
  const displayName =
    act.name?.trim().length ? act.name : (act.title?.trim() ?? "");

  return (
    <ContainerGroup title="Attributes">
      <EntityAttributesGroup
        name={displayName}
        entityId={act.id}
        idOverride={idOverride}
        nameInputId="act-attr-name"
        idInputId="act-attr-id"
        onNameChange={() => {}}
        onDebouncedNameCommit={(name, autoId) => {
          let next = setActName(document, actId, name);
          if (autoId !== null) {
            next = setActMachineId(next, actId, autoId, false);
          }
          onDocumentChange(next);
          if (autoId === null || autoId === actId) {
            return;
          }
          const renamed =
            !next.acts.some((item) => item.id === actId) &&
            next.acts.some((item) => item.id === autoId);
          if (renamed) {
            onSelectedActIdChange?.(autoId);
          }
        }}
        isEntityIdTaken={(id) =>
          document.acts.some((item) => item.id === id && item.id !== actId)
        }
        onEntityIdChange={(id, override, options) => {
          let next = document;
          if (options?.pendingName !== undefined) {
            next = setActName(next, actId, options.pendingName);
          }
          next = setActMachineId(next, actId, id, override);
          onDocumentChange(next);
          const renamed =
            id !== actId &&
            !next.acts.some((item) => item.id === actId) &&
            next.acts.some((item) => item.id === id);
          if (renamed) {
            onSelectedActIdChange?.(id);
          }
        }}
        onResetIdFromName={() => {
          const before = document.acts.find((item) => item.id === actId);
          const next = resetActIdFromName(document, actId);
          onDocumentChange(next);
          if (!before) {
            return;
          }
          const after = next.acts.find(
            (item) => (item.name ?? item.title) === (before.name ?? before.title),
          );
          if (after && after.id !== actId) {
            onSelectedActIdChange?.(after.id);
          }
        }}
      />
      {definitions.length > 0 ? (
        <div className="mt-4 space-y-4">
          {definitions.map((definition) => {
            const value = act.attributeValues?.[definition.machineName];
            const inputId = `act-attr-${definition.machineName}`;
            return (
              <AttributeValueField
                key={definition.machineName}
                definitionLabel={definition.label}
                valueType={definition.valueType}
                value={value}
                inputId={inputId}
                integerError={integerErrors[definition.machineName] ?? null}
                onChange={(next) => {
                  if (
                    definition.valueType === "integer" &&
                    next !== undefined &&
                    typeof next === "number" &&
                    !Number.isInteger(next)
                  ) {
                    setIntegerErrors((prior) => ({
                      ...prior,
                      [definition.machineName]: "Whole numbers only.",
                    }));
                    return;
                  }
                  setIntegerErrors((prior) => ({
                    ...prior,
                    [definition.machineName]: null,
                  }));
                  onDocumentChange(
                    setActAttributeValue(document, actId, definition.machineName, next),
                  );
                }}
              />
            );
          })}
        </div>
      ) : null}
      <TypeFieldDefinitionsPanel
        storyTitle={document.title}
        document={document}
        definitions={definitions}
        entityKind="act"
        compactActions={stackLayout}
        onAdd={(definition) => {
          onDocumentChange(addActAttributeDefinition(document, definition));
        }}
        onUpdate={(machineName, patch) => {
          onDocumentChange(
            updateActAttributeDefinitionWithTypeChange(document, machineName, patch),
          );
        }}
        onRemove={(machineName) => {
          onDocumentChange(removeActAttributeDefinition(document, machineName));
        }}
      />
    </ContainerGroup>
  );
}