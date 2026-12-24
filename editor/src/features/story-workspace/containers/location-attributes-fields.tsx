import { useMemo, useState } from "react";

import type { StoryDocument } from "@storytime/schema";

import type { StoryGraphDocument } from "../story-document-types.js";
import { AttributeValueField } from "../entity-attributes/attribute-value-field.js";
import { EntityAttributesGroup } from "../entity-attributes/entity-attributes-group.js";
import { snakeCaseFromLabel } from "../entity-attributes/snake-case.js";
import { TypeFieldDefinitionsPanel } from "../entity-attributes/type-field-definitions-panel.js";
import {
  addLocationAttributeDefinition,
  removeLocationAttributeDefinition,
  resetLocationIdFromName,
  setLocationAttributeValue,
  setLocationMachineId,
  setLocationName,
  updateLocationAttributeDefinitionWithTypeChange,
  type EntityAttributeDefinition,
} from "../story-graph-mutations.js";
import { ContainerGroup } from "./container-group.js";

function locationIdRenamedInDocument(
  next: StoryGraphDocument,
  setId: string,
  previousLocationId: string,
  nextLocationId: string,
): boolean {
  const set = (next.libraries.sets ?? []).find((item) => item.id === setId);
  const locations = set?.locations ?? [];
  return (
    previousLocationId !== nextLocationId &&
    !locations.some((item) => item.id === previousLocationId) &&
    locations.some((item) => item.id === nextLocationId)
  );
}

type LocationAttributesFieldsProps = {
  document: StoryGraphDocument;
  setId: string;
  locationId: string;
  onDocumentChange: (next: StoryGraphDocument) => void;
  onLocationIdChange?: (locationId: string) => void;
};

export function LocationAttributesFields({
  document,
  setId,
  locationId,
  onDocumentChange,
  onLocationIdChange,
}: LocationAttributesFieldsProps) {
  const set = useMemo(
    () => (document.libraries.sets ?? []).find((item) => item.id === setId),
    [document.libraries.sets, setId],
  );
  const location = useMemo(
    () => set?.locations?.find((item) => item.id === locationId) ?? null,
    [locationId, set?.locations],
  );
  const siblingIds = useMemo(
    () => (set?.locations ?? []).map((item) => item.id),
    [set?.locations],
  );
  const [integerErrors, setIntegerErrors] = useState<Record<string, string | null>>({});

  const definitions = useMemo(
    () => (document.entityAttributeDefinitions?.location ?? []) as EntityAttributeDefinition[],
    [document.entityAttributeDefinitions?.location],
  );

  if (!location) {
    return null;
  }

  const idOverride = location.identity?.idOverride ?? false;
  const displayName = location.name?.trim().length
    ? location.name.trim()
    : (location.title?.trim() ?? "");

  return (
    <ContainerGroup title="Attributes">
      <p className="text-xs text-muted-foreground">This location · values save with the story</p>
      <EntityAttributesGroup
        name={displayName}
        entityId={location.id}
        idOverride={idOverride}
        nameInputId="location-attr-name"
        idInputId="location-attr-id"
        onNameChange={() => {}}
        onDebouncedNameCommit={(name, autoId) => {
          const autoIdTaken =
            autoId !== null && siblingIds.some((id) => id === autoId && id !== locationId);
          let next = setLocationName(document, setId, locationId, name);
          if (autoId !== null && !autoIdTaken) {
            next = setLocationMachineId(next, setId, locationId, autoId, false);
          }
          onDocumentChange(next);
          if (autoId === null || autoId === locationId) {
            return;
          }
          if (locationIdRenamedInDocument(next, setId, locationId, autoId)) {
            onLocationIdChange?.(autoId);
          }
        }}
        isEntityIdTaken={(id) =>
          siblingIds.some((item) => item === id && item !== locationId)
        }
        onEntityIdChange={(id, override, options) => {
          let next = document;
          if (options?.pendingName !== undefined) {
            next = setLocationName(next, setId, locationId, options.pendingName);
          }
          next = setLocationMachineId(next, setId, locationId, id, override);
          onDocumentChange(next);
          if (locationIdRenamedInDocument(next, setId, locationId, id)) {
            onLocationIdChange?.(id);
          }
        }}
        onResetIdFromName={() => {
          const before = set?.locations?.find((item) => item.id === locationId);
          const next = resetLocationIdFromName(document, setId, locationId);
          onDocumentChange(next);
          if (!before) {
            return;
          }
          const label = before.name?.trim() || before.title?.trim() || "";
          const expectedId = snakeCaseFromLabel(label);
          if (
            expectedId.length > 0 &&
            locationIdRenamedInDocument(next, setId, locationId, expectedId)
          ) {
            onLocationIdChange?.(expectedId);
          }
        }}
      />
      {definitions.length > 0 ? (
        <div className="mt-4 space-y-4">
          {definitions.map((definition) => {
            const value = location.attributeValues?.[definition.machineName];
            const inputId = `location-attr-${definition.machineName}`;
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
                    setLocationAttributeValue(
                      document,
                      setId,
                      locationId,
                      definition.machineName,
                      next,
                    ),
                  );
                }}
              />
            );
          })}
        </div>
      ) : null}
      <TypeFieldDefinitionsPanel
        storyTitle={document.title}
        document={document as unknown as StoryDocument}
        definitions={definitions}
        entityKind="location"
        onAdd={(definition) => {
          onDocumentChange(addLocationAttributeDefinition(document, definition));
        }}
        onUpdate={(machineName, patch) => {
          onDocumentChange(
            updateLocationAttributeDefinitionWithTypeChange(document, machineName, patch),
          );
        }}
        onRemove={(machineName) => {
          onDocumentChange(removeLocationAttributeDefinition(document, machineName));
        }}
      />
    </ContainerGroup>
  );
}