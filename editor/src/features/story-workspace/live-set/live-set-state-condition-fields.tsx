import { readListenerStateCondition, type LiveSetListener } from "@storytime/schema";
import { useEffect, useMemo, useRef, useState } from "react";

import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import {
  editableRowsFromListenerCondition,
  listenerConditionFingerprint,
  newEditableListenerConditionRow,
  serializeEditableListenerConditionRows,
  type EditableListenerConditionRow,
} from "@/features/story-workspace/story-effects/listener-state-condition-codec.js";

type LiveSetStateConditionFieldsProps = {
  document: StoryGraphDocument;
  listener: LiveSetListener;
  onPersistCondition: (condition: ReturnType<typeof readListenerStateCondition>) => void;
};

export function LiveSetStateConditionFields({
  document,
  listener,
  onPersistCondition,
}: LiveSetStateConditionFieldsProps) {
  const condition = readListenerStateCondition(listener);
  const fingerprint = useMemo(() => listenerConditionFingerprint(condition), [condition]);
  const [rows, setRows] = useState<EditableListenerConditionRow[]>(() =>
    editableRowsFromListenerCondition(condition),
  );
  const lastSyncedRef = useRef(fingerprint);
  const conditionRef = useRef(condition);
  conditionRef.current = condition;

  useEffect(() => {
    if (fingerprint === lastSyncedRef.current) {
      return;
    }
    lastSyncedRef.current = fingerprint;
    setRows(editableRowsFromListenerCondition(conditionRef.current));
  }, [fingerprint]);

  const emitRows = (nextRows: EditableListenerConditionRow[]) => {
    setRows(nextRows);
    const serialized = serializeEditableListenerConditionRows(nextRows, document);
    lastSyncedRef.current = listenerConditionFingerprint(serialized);
    onPersistCondition(serialized);
  };

  const updateRow = (rowId: string, patch: Partial<EditableListenerConditionRow>) => {
    emitRows(rows.map((row) => (row.id === rowId ? { ...row, ...patch } : row)));
  };

  return (
    <div className="space-y-3 rounded-md border border-dashed border-border bg-muted/20 p-3">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        State condition
      </h4>
      <p className="text-xs text-muted-foreground">
        Listener runs only when every row matches story state at event time.
      </p>
      {rows.map((row, index) => (
        <div
          key={row.id}
          className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div className="space-y-1">
            <label
              className="text-xs font-medium text-muted-foreground"
              htmlFor={`listener-cond-path-${listener.id}-${index}`}
            >
              Path
            </label>
            <select
              id={`listener-cond-path-${listener.id}-${index}`}
              className="min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={row.path}
              onChange={(event) =>
                updateRow(row.id, {
                  path: event.target.value === "attribute" ? "attribute" : "flag",
                })
              }
            >
              <option value="flag">Story flag</option>
              <option value="attribute">Entity attribute</option>
            </select>
          </div>
          <div className="space-y-1">
            <label
              className="text-xs font-medium text-muted-foreground"
              htmlFor={`listener-cond-key-${listener.id}-${index}`}
            >
              Key
            </label>
            <input
              id={`listener-cond-key-${listener.id}-${index}`}
              className="min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={row.key}
              onChange={(event) => updateRow(row.id, { key: event.target.value })}
              placeholder="bar_phase"
            />
          </div>
          <div className="space-y-1">
            <label
              className="text-xs font-medium text-muted-foreground"
              htmlFor={`listener-cond-op-${listener.id}-${index}`}
            >
              Operator
            </label>
            <select
              id={`listener-cond-op-${listener.id}-${index}`}
              className="min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={row.operator}
              onChange={(event) =>
                updateRow(row.id, {
                  operator: event.target.value === "notEquals" ? "notEquals" : "equals",
                })
              }
            >
              <option value="equals">equals</option>
              <option value="notEquals">not equals</option>
            </select>
          </div>
          <div className="space-y-1">
            <label
              className="text-xs font-medium text-muted-foreground"
              htmlFor={`listener-cond-val-${listener.id}-${index}`}
            >
              Value
            </label>
            <input
              id={`listener-cond-val-${listener.id}-${index}`}
              className="min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={row.value}
              onChange={(event) => updateRow(row.id, { value: event.target.value })}
              placeholder="2"
            />
          </div>
        </div>
      ))}
      <button
        type="button"
        className="rounded-md border border-border bg-background px-3 py-2 text-sm hover:bg-muted/40"
        onClick={() => emitRows([...rows, newEditableListenerConditionRow()])}
      >
        Add condition (AND)
      </button>
      {rows.length > 1 ? (
        <button
          type="button"
          className="ml-2 rounded-md border border-border bg-background px-3 py-2 text-sm hover:bg-muted/40"
          onClick={() => emitRows(rows.slice(0, -1))}
        >
          Remove condition
        </button>
      ) : null}
    </div>
  );
}