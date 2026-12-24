import { useMemo, useState } from "react";

import type { StoryGraphDocument } from "../story-document-types.js";
import { AttributeValueField } from "../entity-attributes/attribute-value-field.js";
import { EntityAttributesGroup } from "../entity-attributes/entity-attributes-group.js";
import { TypeFieldDefinitionsPanel } from "../entity-attributes/type-field-definitions-panel.js";
import {
  addSceneAttributeDefinition,
  removeSceneAttributeDefinition,
  resetSceneIdFromName,
  setSceneAttributeValue,
  setSceneMachineId,
  setSceneName,
  updateSceneAttributeDefinitionWithTypeChange,
  type EntityAttributeDefinition,
} from "../story-graph-mutations.js";
import { ContainerGroup } from "./container-group.js";

type SceneAttributesFieldsProps = {
  document: StoryGraphDocument;
  sceneId: string;
  onDocumentChange: (next: StoryGraphDocument) => void;
  onSelectedSceneIdChange?: (sceneId: string) => void;
  stackLayout?: boolean;
};

export function SceneAttributesFields({
  document,
  sceneId,
  onDocumentChange,
  onSelectedSceneIdChange,
  stackLayout = false,
}: SceneAttributesFieldsProps) {
  const scene = document.scenes.find((item) => item.id === sceneId);
  const [integerErrors, setIntegerErrors] = useState<Record<string, string | null>>({});

  const definitions = useMemo(
    () =>
      (document.entityAttributeDefinitions?.scene ?? []) as EntityAttributeDefinition[],
    [document.entityAttributeDefinitions?.scene],
  );

  if (!scene) {
    return null;
  }

  const idOverride = scene.identity?.idOverride ?? false;
  const displayName =
    scene.name?.trim().length ? scene.name : (scene.title?.trim() ?? "");

  return (
    <ContainerGroup title="Attributes">
      <EntityAttributesGroup
        name={displayName}
        entityId={scene.id}
        idOverride={idOverride}
        nameInputId="scene-attr-name"
        idInputId="scene-attr-id"
        onNameChange={() => {}}
        onDebouncedNameCommit={(name, autoId) => {
          let next = setSceneName(document, sceneId, name);
          if (autoId !== null) {
            next = setSceneMachineId(next, sceneId, autoId, false);
          }
          onDocumentChange(next);
          if (autoId === null || autoId === sceneId) {
            return;
          }
          const renamed =
            !next.scenes.some((item) => item.id === sceneId) &&
            next.scenes.some((item) => item.id === autoId);
          if (renamed) {
            onSelectedSceneIdChange?.(autoId);
          }
        }}
        isEntityIdTaken={(id) =>
          document.scenes.some((item) => item.id === id && item.id !== sceneId)
        }
        onEntityIdChange={(id, override, options) => {
          let next = document;
          if (options?.pendingName !== undefined) {
            next = setSceneName(next, sceneId, options.pendingName);
          }
          next = setSceneMachineId(next, sceneId, id, override);
          onDocumentChange(next);
          const renamed =
            id !== sceneId &&
            !next.scenes.some((item) => item.id === sceneId) &&
            next.scenes.some((item) => item.id === id);
          if (renamed) {
            onSelectedSceneIdChange?.(id);
          }
        }}
        onResetIdFromName={() => {
          const before = document.scenes.find((item) => item.id === sceneId);
          const next = resetSceneIdFromName(document, sceneId);
          onDocumentChange(next);
          if (!before) {
            return;
          }
          const after = next.scenes.find(
            (item) => item.entryBeatId === before.entryBeatId,
          );
          if (after && after.id !== sceneId) {
            onSelectedSceneIdChange?.(after.id);
          }
        }}
      />
      {definitions.length > 0 ? (
        <div className="mt-4 space-y-4">
          {definitions.map((definition) => {
            const value = scene.attributeValues?.[definition.machineName];
            const inputId = `scene-attr-${definition.machineName}`;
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
                    setSceneAttributeValue(document, sceneId, definition.machineName, next),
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
        compactActions={stackLayout}
        onAdd={(definition) => {
          onDocumentChange(addSceneAttributeDefinition(document, definition));
        }}
        onUpdate={(machineName, patch) => {
          onDocumentChange(
            updateSceneAttributeDefinitionWithTypeChange(document, machineName, patch),
          );
        }}
        onRemove={(machineName) => {
          onDocumentChange(removeSceneAttributeDefinition(document, machineName));
        }}
      />
    </ContainerGroup>
  );
}