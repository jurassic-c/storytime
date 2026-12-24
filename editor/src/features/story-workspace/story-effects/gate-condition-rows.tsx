import type { GateExpression } from "@storytime/schema";
import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";

import {
  editableRowsFromGates,
  newEditableGateRow,
  serializeEditableGateRows,
  type EditableGateRow,
} from "./gate-condition-codec.js";

export function gateSummaryLabel(
  gates: GateExpression[] | undefined,
  isElse?: boolean,
  options?: { compact?: boolean },
): string {
  if (isElse) {
    return "Else fallback";
  }
  if (!gates || gates.length === 0) {
    return "No gates";
  }
  const first = gates[0];
  if (first?.op === "eq" && first.key) {
    const op = first.source === "attribute" ? "attribute" : "flag";
    const text = `${op} ${first.key} equals ${String(first.value ?? "")}`;
    return options?.compact ? text : `gated: ${text}`;
  }
  return `${gates.length} gate${gates.length === 1 ? "" : "s"}`;
}

type GateConditionRowsProps = {
  gates: GateExpression[] | undefined;
  document?: StoryGraphDocument;
  disabled?: boolean;
  onGatesChange: (gates: GateExpression[] | undefined) => void;
  idPrefix?: string;
};

function gatesFingerprint(gates: GateExpression[] | undefined): string {
  return JSON.stringify(gates ?? []);
}

export function GateConditionRows({
  gates,
  document,
  disabled = false,
  onGatesChange,
  idPrefix = "gate",
}: GateConditionRowsProps) {
  const fingerprint = useMemo(() => gatesFingerprint(gates), [gates]);
  const [rows, setRows] = useState<EditableGateRow[]>(() => editableRowsFromGates(gates).rows);
  const [passthrough, setPassthrough] = useState<GateExpression[]>(
    () => editableRowsFromGates(gates).passthrough,
  );

  // Fingerprint of the gates this component last emitted (or was seeded with). The parent
  // feeding those same gates back must not reseed rows, or row ids/focus/draft rows are lost.
  const lastSyncedRef = useRef(fingerprint);
  const gatesRef = useRef(gates);
  gatesRef.current = gates;

  useEffect(() => {
    if (fingerprint === lastSyncedRef.current) {
      return;
    }
    lastSyncedRef.current = fingerprint;
    const split = editableRowsFromGates(gatesRef.current);
    setRows(split.rows);
    setPassthrough(split.passthrough);
  }, [fingerprint]);

  const emitRows = (nextRows: EditableGateRow[]) => {
    setRows(nextRows);
    const serialized = serializeEditableGateRows(nextRows, document, passthrough);
    lastSyncedRef.current = gatesFingerprint(serialized);
    onGatesChange(serialized);
  };

  return (
    <div className="space-y-3" data-testid="gate-condition-rows">
      <p className="text-xs text-muted-foreground">
        All gates must pass for this path to be offered or taken. Choice options use gates to hide
        unavailable picks.
      </p>
      {passthrough.length > 0 ? (
        <p className="text-xs text-muted-foreground" data-testid="gate-passthrough-notice">
          This path also has advanced gates that are preserved but not editable here (
          {passthrough.length}).
        </p>
      ) : null}
      {rows.map((row, index) => (
        <div key={row.id} className="grid gap-2 rounded-md border p-2 sm:grid-cols-4">
          <div className="space-y-1">
            <Label htmlFor={`${idPrefix}-path-${index}`}>Target</Label>
            <select
              id={`${idPrefix}-path-${index}`}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              disabled={disabled}
              value={row.path}
              onChange={(event) => {
                const next = [...rows];
                next[index] = {
                  ...row,
                  path: event.target.value === "attribute" ? "attribute" : "flag",
                };
                emitRows(next);
              }}
            >
              <option value="flag">Story flag</option>
              <option value="attribute">Attribute path</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${idPrefix}-key-${index}`}>Key / path</Label>
            <input
              id={`${idPrefix}-key-${index}`}
              type="text"
              disabled={disabled}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={row.key}
              onChange={(event) => {
                const next = [...rows];
                next[index] = { ...row, key: event.target.value };
                emitRows(next);
              }}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${idPrefix}-op-${index}`}>Operator</Label>
            <select
              id={`${idPrefix}-op-${index}`}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              disabled={disabled}
              value={row.operator}
              onChange={(event) => {
                const next = [...rows];
                next[index] = {
                  ...row,
                  operator: event.target.value === "notEquals" ? "notEquals" : "equals",
                };
                emitRows(next);
              }}
            >
              <option value="equals">equals</option>
              <option value="notEquals">not equals</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${idPrefix}-val-${index}`}>Value</Label>
            <div className="flex gap-2">
              <input
                id={`${idPrefix}-val-${index}`}
                type="text"
                disabled={disabled}
                className="flex h-10 min-w-0 flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={row.value}
                onChange={(event) => {
                  const next = [...rows];
                  next[index] = { ...row, value: event.target.value };
                  emitRows(next);
                }}
              />
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="min-h-10 shrink-0"
                disabled={disabled || rows.length <= 1}
                onClick={() => emitRows(rows.filter((item) => item.id !== row.id))}
              >
                Remove
              </Button>
            </div>
          </div>
        </div>
      ))}
      <Button
        type="button"
        size="sm"
        variant="secondary"
        className="min-h-11"
        disabled={disabled}
        onClick={() => emitRows([...rows, newEditableGateRow()])}
      >
        Add gate (AND)
      </Button>
    </div>
  );
}