import { useMemo, useState } from "react";

import type { StoryGraphDocument } from "../story-document-types.js";
import { AttributeValueField } from "../entity-attributes/attribute-value-field.js";
import { EntityAttributesGroup } from "../entity-attributes/entity-attributes-group.js";
import { TypeFieldDefinitionsPanel } from "../entity-attributes/type-field-definitions-panel.js";
import {
  addBeatAttributeDefinition,
  removeBeatAttributeDefinition,
  resetBeatIdFromName,
  setBeatAttributeValue,
  setBeatMachineId,
  setBeatName,
  updateBeatAttributeDefinitionWithTypeChange,
  type EntityAttributeDefinition,
} from "../story-graph-mutations.js";
import { ContainerGroup } from "./container-group.js";

type BeatAttributesFieldsProps = {
  document: StoryGraphDocument;
  beatId: string;
  onDocumentChange: (next: StoryGraphDocument) => void;
  onBeatIdChange?: (beatId: string) => void;
  stackLayout?: boolean;
};

export function BeatAttributesFields({
  document,
  beatId,
  onDocumentChange,
  onBeatIdChange,
  stackLayout = false,
}: BeatAttributesFieldsProps) {
  const beat = document.beats.find((item) => item.id === beatId);
  const [integerErrors, setIntegerErrors] = useState<Record<string, string | null>>({});

  const definitions = useMemo(
    () =>
      (document.entityAttributeDefinitions?.beat ?? []) as EntityAttributeDefinition[],
    [document.entityAttributeDefinitions?.beat],
  );

  if (!beat) {
    return null;
  }

  const idOverride = beat.identity?.idOverride ?? false;
  const displayName =
    beat.name?.trim().length ? beat.name : (beat.title?.trim() ?? "");

  const group = (
    <>
      <EntityAttributesGroup
        name={displayName}
        entityId={beat.id}
        idOverride={idOverride}
        nameInputId="beat-attr-name"
        idInputId="beat-attr-id"
        onNameChange={() => {}}
        deferStructuralEntityIdUntilNameBlur
        onDebouncedNameCommit={(name) => {
          onDocumentChange(setBeatName(document, beatId, name));
        }}
        onStructuralEntityIdCommit={(name, autoId) => {
          let next = setBeatName(document, beatId, name);
          if (autoId === null || autoId === beatId) {
            onDocumentChange(next);
            return;
          }
          if (document.beats.some((item) => item.id === autoId && item.id !== beatId)) {
            return;
          }
          next = setBeatMachineId(next, beatId, autoId, false);
          onDocumentChange(next);
          const renamed =
            !next.beats.some((item) => item.id === beatId) &&
            next.beats.some((item) => item.id === autoId);
          if (renamed) {
            onBeatIdChange?.(autoId);
          }
        }}
        isEntityIdTaken={(id) =>
          document.beats.some((item) => item.id === id && item.id !== beatId)
        }
        onEntityIdChange={(id, override, options) => {
          let next = document;
          if (options?.pendingName !== undefined) {
            next = setBeatName(next, beatId, options.pendingName);
          }
          next = setBeatMachineId(next, beatId, id, override);
          onDocumentChange(next);
          const renamed =
            id !== beatId &&
            !next.beats.some((item) => item.id === beatId) &&
            next.beats.some((item) => item.id === id);
          if (renamed) {
            onBeatIdChange?.(id);
          }
        }}
        onResetIdFromName={() => {
          const before = document.beats.find((item) => item.id === beatId);
          const next = resetBeatIdFromName(document, beatId);
          onDocumentChange(next);
          if (!before) {
            return;
          }
          const after = next.beats.find(
            (item) =>
              item.sceneId === before.sceneId &&
              item.kind === before.kind &&
              (item.name ?? item.title) === (before.name ?? before.title),
          );
          if (after && after.id !== beatId) {
            onBeatIdChange?.(after.id);
          }
        }}
      />
      {definitions.length > 0 ? (
        <div className="mt-4 space-y-4">
          {definitions.map((definition) => {
            const value = beat.attributeValues?.[definition.machineName];
            const inputId = `beat-attr-${definition.machineName}`;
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
                    setBeatAttributeValue(document, beatId, definition.machineName, next),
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
        entityKind="beat"
        compactActions={stackLayout}
        onAdd={(definition) => {
          onDocumentChange(addBeatAttributeDefinition(document, definition));
        }}
        onUpdate={(machineName, patch) => {
          onDocumentChange(
            updateBeatAttributeDefinitionWithTypeChange(document, machineName, patch),
          );
        }}
        onRemove={(machineName) => {
          onDocumentChange(removeBeatAttributeDefinition(document, machineName));
        }}
      />
    </>
  );

  return <ContainerGroup title="Attributes">{group}</ContainerGroup>;
}