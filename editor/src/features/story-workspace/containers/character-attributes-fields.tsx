import { useMemo, useState } from "react";

import type { StoryDocument } from "@storytime/schema";

import type { StoryGraphDocument } from "../story-document-types.js";
import { AttributeValueField } from "../entity-attributes/attribute-value-field.js";
import { EntityAttributesGroup } from "../entity-attributes/entity-attributes-group.js";
import { snakeCaseFromLabel } from "../entity-attributes/snake-case.js";
import { TypeFieldDefinitionsPanel } from "../entity-attributes/type-field-definitions-panel.js";
import {
  addCharacterAttributeDefinition,
  removeCharacterAttributeDefinition,
  resetCharacterIdFromName,
  setCharacterAttributeValue,
  setCharacterMachineId,
  setCharacterName,
  updateCharacterAttributeDefinitionWithTypeChange,
  type EntityAttributeDefinition,
} from "../story-graph-mutations.js";
import { ContainerGroup } from "./container-group.js";

function characterIdRenamedInDocument(
  next: StoryGraphDocument,
  previousCharacterId: string,
  nextCharacterId: string,
): boolean {
  const characters = next.libraries.characters ?? [];
  return (
    previousCharacterId !== nextCharacterId &&
    !characters.some((item) => item.id === previousCharacterId) &&
    characters.some((item) => item.id === nextCharacterId)
  );
}

type CharacterAttributesFieldsProps = {
  document: StoryGraphDocument;
  characterId: string;
  onDocumentChange: (next: StoryGraphDocument) => void;
  onCharacterIdChange?: (characterId: string) => void;
};

export function CharacterAttributesFields({
  document,
  characterId,
  onDocumentChange,
  onCharacterIdChange,
}: CharacterAttributesFieldsProps) {
  const character = useMemo(
    () => (document.libraries.characters ?? []).find((item) => item.id === characterId),
    [document.libraries.characters, characterId],
  );
  const [integerErrors, setIntegerErrors] = useState<Record<string, string | null>>({});

  const definitions = useMemo(
    () =>
      (document.entityAttributeDefinitions?.character ?? []) as EntityAttributeDefinition[],
    [document.entityAttributeDefinitions?.character],
  );

  if (!character) {
    return null;
  }

  const idOverride = character.identity?.idOverride ?? false;
  const displayName = character.name?.trim().length
    ? character.name.trim()
    : (character.title?.trim() ?? "");

  return (
    <ContainerGroup title="Attributes">
      <p className="text-xs text-muted-foreground">This character · values save with the story</p>
      <EntityAttributesGroup
        name={displayName}
        entityId={character.id}
        idOverride={idOverride}
        nameInputId="character-attr-name"
        idInputId="character-attr-id"
        onNameChange={() => {}}
        onDebouncedNameCommit={(name, autoId) => {
          const characters = document.libraries.characters ?? [];
          const autoIdTaken =
            autoId !== null &&
            characters.some((item) => item.id === autoId && item.id !== characterId);
          let next = setCharacterName(document, characterId, name);
          if (autoId !== null && !autoIdTaken) {
            next = setCharacterMachineId(next, characterId, autoId, false);
          }
          onDocumentChange(next);
          if (autoId === null || autoId === characterId) {
            return;
          }
          if (characterIdRenamedInDocument(next, characterId, autoId)) {
            onCharacterIdChange?.(autoId);
          }
        }}
        isEntityIdTaken={(id) =>
          (document.libraries.characters ?? []).some(
            (item) => item.id === id && item.id !== characterId,
          )
        }
        onEntityIdChange={(id, override, options) => {
          let next = document;
          if (options?.pendingName !== undefined) {
            next = setCharacterName(next, characterId, options.pendingName);
          }
          next = setCharacterMachineId(next, characterId, id, override);
          onDocumentChange(next);
          if (characterIdRenamedInDocument(next, characterId, id)) {
            onCharacterIdChange?.(id);
          }
        }}
        onResetIdFromName={() => {
          const before = (document.libraries.characters ?? []).find(
            (item) => item.id === characterId,
          );
          const next = resetCharacterIdFromName(document, characterId);
          onDocumentChange(next);
          if (!before) {
            return;
          }
          const label = before.name?.trim() || before.title?.trim() || "";
          const expectedId = snakeCaseFromLabel(label);
          if (
            expectedId.length > 0 &&
            characterIdRenamedInDocument(next, characterId, expectedId)
          ) {
            onCharacterIdChange?.(expectedId);
          }
        }}
      />
      {definitions.length > 0 ? (
        <div className="mt-4 space-y-4">
          {definitions.map((definition) => {
            const value = character.attributeValues?.[definition.machineName];
            const inputId = `character-attr-${definition.machineName}`;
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
                    setCharacterAttributeValue(
                      document,
                      characterId,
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
        entityKind="character"
        onAdd={(definition) => {
          onDocumentChange(addCharacterAttributeDefinition(document, definition));
        }}
        onUpdate={(machineName, patch) => {
          onDocumentChange(
            updateCharacterAttributeDefinitionWithTypeChange(document, machineName, patch),
          );
        }}
        onRemove={(machineName) => {
          onDocumentChange(removeCharacterAttributeDefinition(document, machineName));
        }}
      />
    </ContainerGroup>
  );
}