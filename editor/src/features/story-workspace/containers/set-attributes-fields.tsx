import { useMemo } from "react";

import type { StoryGraphDocument } from "../story-document-types.js";
import { EntityAttributesGroup } from "../entity-attributes/entity-attributes-group.js";
import { snakeCaseFromLabel } from "../entity-attributes/snake-case.js";
import {
  resetSetIdFromName,
  setSetMachineId,
  setSetName,
} from "../story-graph-mutations.js";
import { ContainerGroup } from "./container-group.js";

function setIdRenamedInDocument(
  next: StoryGraphDocument,
  previousSetId: string,
  nextSetId: string,
): boolean {
  const sets = next.libraries.sets ?? [];
  return (
    previousSetId !== nextSetId &&
    !sets.some((item) => item.id === previousSetId) &&
    sets.some((item) => item.id === nextSetId)
  );
}

type SetAttributesFieldsProps = {
  document: StoryGraphDocument;
  setId: string;
  onDocumentChange: (next: StoryGraphDocument) => void;
  onSetIdChange?: (setId: string) => void;
};

export function SetAttributesFields({
  document,
  setId,
  onDocumentChange,
  onSetIdChange,
}: SetAttributesFieldsProps) {
  const set = useMemo(
    () => (document.libraries.sets ?? []).find((item) => item.id === setId),
    [document.libraries.sets, setId],
  );

  if (!set) {
    return null;
  }

  const idOverride = set.identity?.idOverride ?? false;
  const displayName = set.name?.trim().length ? set.name.trim() : (set.title?.trim() ?? "");

  return (
    <ContainerGroup title="Identity">
      <EntityAttributesGroup
        name={displayName}
        entityId={set.id}
        idOverride={idOverride}
        nameInputId="set-attr-name"
        idInputId="set-attr-id"
        onNameChange={() => {}}
        onDebouncedNameCommit={(name, autoId) => {
          const sets = document.libraries.sets ?? [];
          const autoIdTaken =
            autoId !== null && sets.some((item) => item.id === autoId && item.id !== setId);
          let next = setSetName(document, setId, name);
          if (autoId !== null && !autoIdTaken) {
            next = setSetMachineId(next, setId, autoId, false);
          }
          onDocumentChange(next);
          if (autoId === null || autoId === setId) {
            return;
          }
          if (setIdRenamedInDocument(next, setId, autoId)) {
            onSetIdChange?.(autoId);
          }
        }}
        isEntityIdTaken={(id) =>
          (document.libraries.sets ?? []).some(
            (item) => item.id === id && item.id !== setId,
          )
        }
        onEntityIdChange={(id, override, options) => {
          let next = document;
          if (options?.pendingName !== undefined) {
            next = setSetName(next, setId, options.pendingName);
          }
          next = setSetMachineId(next, setId, id, override);
          onDocumentChange(next);
          if (setIdRenamedInDocument(next, setId, id)) {
            onSetIdChange?.(id);
          }
        }}
        onResetIdFromName={() => {
          const before = (document.libraries.sets ?? []).find((item) => item.id === setId);
          const next = resetSetIdFromName(document, setId);
          onDocumentChange(next);
          if (!before) {
            return;
          }
          const label = before.name?.trim() || before.title?.trim() || "";
          const expectedId = snakeCaseFromLabel(label);
          if (
            expectedId.length > 0 &&
            setIdRenamedInDocument(next, setId, expectedId)
          ) {
            onSetIdChange?.(expectedId);
          }
        }}
      />
    </ContainerGroup>
  );
}