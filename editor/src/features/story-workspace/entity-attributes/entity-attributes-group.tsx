import { useEffect, useRef, useState } from "react";

import { ENTITY_ID_PATTERN } from "@storytime/schema";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

import { snakeCaseFromLabel } from "./snake-case.js";

const NAME_DEBOUNCE_MS = 250;
const INVALID_ID_MESSAGE = "Use lowercase letters, numbers, and underscores.";
const DUPLICATE_ID_MESSAGE = "That ID is already in use.";

export type EntityIdChangeOptions = {
  /** Uncommitted Name draft included atomically with manual ID commit. */
  pendingName?: string;
};

type EntityAttributesGroupProps = {
  name: string;
  entityId: string;
  idOverride: boolean;
  nameInputId?: string;
  idInputId?: string;
  onNameChange: (name: string) => void;
  onEntityIdChange: (
    id: string,
    idOverride: boolean,
    options?: EntityIdChangeOptions,
  ) => void;
  /** When set, debounced Name commits call this once (name + optional slug ID) instead of separate callbacks. */
  onDebouncedNameCommit?: (name: string, autoEntityId: string | null) => void;
  /** Beat editor: debounce updates name/ID display only; structural rename runs on Name blur. */
  deferStructuralEntityIdUntilNameBlur?: boolean;
  onStructuralEntityIdCommit?: (name: string, autoEntityId: string | null) => void;
  isEntityIdTaken?: (id: string) => boolean;
  onResetIdFromName: () => void;
  /** When true, ID is display-only until rename ships (Character editor Phase 04). */
  entityIdReadOnly?: boolean;
};

export function EntityAttributesGroup({
  name,
  entityId,
  idOverride,
  nameInputId = "entity-attr-name",
  idInputId = "entity-attr-id",
  onNameChange,
  onEntityIdChange,
  onDebouncedNameCommit,
  deferStructuralEntityIdUntilNameBlur = false,
  onStructuralEntityIdCommit,
  isEntityIdTaken,
  onResetIdFromName,
  entityIdReadOnly = false,
}: EntityAttributesGroupProps) {
  const [localName, setLocalName] = useState(name);
  const [localId, setLocalId] = useState(entityId);
  const [idError, setIdError] = useState<string | null>(null);
  const [copyLabel, setCopyLabel] = useState("Copy ID");
  const skipDebounceRef = useRef(false);
  const nameDirtyRef = useRef(false);
  const idFocusedRef = useRef(false);
  const idDirtyRef = useRef(false);
  const nameDebounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onDebouncedNameCommitRef = useRef(onDebouncedNameCommit);
  const onNameChangeRef = useRef(onNameChange);
  const onEntityIdChangeRef = useRef(onEntityIdChange);
  onDebouncedNameCommitRef.current = onDebouncedNameCommit;
  onNameChangeRef.current = onNameChange;
  onEntityIdChangeRef.current = onEntityIdChange;

  const clearNameDebounceTimer = () => {
    if (nameDebounceTimerRef.current !== null) {
      window.clearTimeout(nameDebounceTimerRef.current);
      nameDebounceTimerRef.current = null;
    }
  };

  const commitPendingName = () => {
    clearNameDebounceTimer();
    if (!nameDirtyRef.current) {
      return;
    }
    nameDirtyRef.current = false;
    const slug =
      !idOverride && !entityIdReadOnly ? snakeCaseFromLabel(localName) : null;
    const canSyncIdDraft =
      !entityIdReadOnly &&
      !idOverride &&
      !idFocusedRef.current &&
      !idDirtyRef.current;
    if (canSyncIdDraft && slug && slug.length > 0) {
      setLocalId(slug);
    }

    const debouncedNameCommit = onDebouncedNameCommitRef.current;
    if (debouncedNameCommit) {
      if (!idOverride && !entityIdReadOnly) {
        debouncedNameCommit(localName, slug && slug.length > 0 ? slug : null);
      } else {
        debouncedNameCommit(localName, null);
      }
      return;
    }
    onNameChangeRef.current(localName);
    if (!entityIdReadOnly && !idOverride && slug && slug.length > 0) {
      onEntityIdChangeRef.current(slug, false);
    }
  };

  useEffect(() => {
    skipDebounceRef.current = true;
    nameDirtyRef.current = false;
    setLocalName(name);
  }, [name]);

  useEffect(() => {
    if (idFocusedRef.current || idDirtyRef.current) {
      return;
    }
    setLocalId(entityId);
    setIdError(null);
  }, [entityId]);

  useEffect(() => {
    if (skipDebounceRef.current) {
      skipDebounceRef.current = false;
      return;
    }
    const handle = window.setTimeout(() => {
      commitPendingName();
    }, NAME_DEBOUNCE_MS);
    nameDebounceTimerRef.current = handle;
    return () => {
      window.clearTimeout(handle);
      if (nameDebounceTimerRef.current === handle) {
        nameDebounceTimerRef.current = null;
      }
    };
  }, [entityIdReadOnly, localName, idOverride]);

  const attemptIdCommit = () => {
    const trimmed = localId.trim();
    if (!trimmed.length || !ENTITY_ID_PATTERN.test(trimmed)) {
      setIdError(INVALID_ID_MESSAGE);
      return;
    }
    if (isEntityIdTaken?.(trimmed)) {
      setIdError(DUPLICATE_ID_MESSAGE);
      return;
    }

    setIdError(null);
    const manualOverrideFlip = idDirtyRef.current && !idOverride;
    if (trimmed === entityId && !manualOverrideFlip) {
      idDirtyRef.current = false;
      return;
    }

    const pendingName = nameDirtyRef.current ? localName : undefined;
    if (pendingName !== undefined) {
      nameDirtyRef.current = false;
      clearNameDebounceTimer();
    }
    if (pendingName !== undefined) {
      onEntityIdChange(trimmed, true, { pendingName });
    } else {
      onEntityIdChange(trimmed, true);
    }
    idDirtyRef.current = false;
  };

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(entityId);
      setCopyLabel("Copied");
      window.setTimeout(() => setCopyLabel("Copy ID"), 1500);
    } catch {
      setCopyLabel("Copy failed");
      window.setTimeout(() => setCopyLabel("Copy ID"), 1500);
    }
  };

  const idHelpId = `${idInputId}-help`;
  const idErrorId = `${idInputId}-error`;
  const idDescribedBy = idError
    ? `${idHelpId} ${idErrorId}`
    : idHelpId;

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor={nameInputId}>
          Name <span className="text-xs font-normal text-muted-foreground">Built-in</span>
        </Label>
        <input
          id={nameInputId}
          type="text"
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          value={localName}
          onChange={(event) => {
            nameDirtyRef.current = true;
            setLocalName(event.target.value);
          }}
          onBlur={() => {
            commitPendingName();
            if (
              deferStructuralEntityIdUntilNameBlur &&
              onStructuralEntityIdCommit &&
              !idOverride &&
              !entityIdReadOnly
            ) {
              const slug = snakeCaseFromLabel(localName);
              onStructuralEntityIdCommit(
                localName,
                slug.length > 0 ? slug : null,
              );
            }
          }}
        />
        <p className="text-xs text-muted-foreground">
          Shown on the graph, outline, and in play.
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor={idInputId}>
          ID <span className="text-xs font-normal text-muted-foreground">Built-in</span>
        </Label>
        <div className="flex gap-2">
          <input
            id={idInputId}
            type="text"
            spellCheck={false}
            readOnly={entityIdReadOnly}
            className="flex h-10 min-w-0 flex-1 rounded-md border border-input bg-background px-3 py-2 font-mono text-sm read-only:cursor-default read-only:opacity-100"
            value={localId}
            aria-invalid={idError ? true : undefined}
            aria-describedby={idDescribedBy}
            aria-readonly={entityIdReadOnly ? true : undefined}
            onFocus={() => {
              idFocusedRef.current = true;
            }}
            onChange={(event) => {
              if (entityIdReadOnly) {
                return;
              }
              idDirtyRef.current = true;
              setLocalId(event.target.value);
              if (idError) {
                setIdError(null);
              }
            }}
            onBlur={() => {
              idFocusedRef.current = false;
              if (!entityIdReadOnly) {
                attemptIdCommit();
              }
            }}
            onKeyDown={(event) => {
              if (entityIdReadOnly) {
                return;
              }
              if (event.key === "Enter") {
                event.preventDefault();
                attemptIdCommit();
              }
            }}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-10 shrink-0"
            onClick={() => void handleCopyId()}
          >
            {copyLabel}
          </Button>
        </div>
        {idError ? (
          <p id={idErrorId} className="text-xs text-destructive">
            {idError}
          </p>
        ) : null}
        {entityIdReadOnly ? (
          <p id={idHelpId} className="text-xs text-muted-foreground">
            ID is read-only for now. Renaming with scene and gate updates ships in the next release.
          </p>
        ) : idOverride ? (
          <>
            <p id={idHelpId} className="text-xs text-amber-700 dark:text-amber-400">
              ID was edited manually — Name changes will not update it.
            </p>
            <button
              type="button"
              className="min-h-10 text-xs font-medium text-primary underline-offset-4 hover:underline lg:min-h-0"
              onClick={() => {
                setIdError(null);
                idDirtyRef.current = false;
                setLocalId(entityId);
                onResetIdFromName();
              }}
            >
              Reset ID from Name
            </button>
          </>
        ) : (
          <p id={idHelpId} className="text-xs text-muted-foreground">
            Updates from Name until you edit ID yourself.
          </p>
        )}
      </div>
    </div>
  );
}