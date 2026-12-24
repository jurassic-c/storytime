import type { ListenerStateCondition } from "@storytime/schema";

import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";

import {
  coerceGateValueInput,
  resolveGateValueType,
} from "./gate-condition-codec.js";

export type EditableListenerConditionRow = {
  id: string;
  path: "flag" | "attribute";
  key: string;
  operator: "equals" | "notEquals";
  value: string;
};

let nextListenerConditionRowId = 0;
export function newEditableListenerConditionRow(): EditableListenerConditionRow {
  nextListenerConditionRowId += 1;
  return {
    id: `listener-cond-row-${nextListenerConditionRowId}`,
    path: "flag",
    key: "",
    operator: "equals",
    value: "",
  };
}

export function listenerConditionFingerprint(
  condition: ListenerStateCondition | null,
): string {
  return JSON.stringify(condition ?? null);
}

function pushSerializedRow(
  eq: { source: "flag" | "attribute"; key: string; value: unknown },
  negated: boolean,
  rows: EditableListenerConditionRow[],
): void {
  rows.push({
    id: newEditableListenerConditionRow().id,
    path: eq.source === "flag" ? "flag" : "attribute",
    key: eq.key,
    operator: negated ? "notEquals" : "equals",
    value: eq.value == null ? "" : String(eq.value),
  });
}

export function editableRowsFromListenerCondition(
  condition: ListenerStateCondition | null,
): EditableListenerConditionRow[] {
  if (!condition) {
    return [newEditableListenerConditionRow()];
  }
  const rows: EditableListenerConditionRow[] = [];
  if (condition.op === "and") {
    for (const gate of condition.gates) {
      if (gate.op === "eq") {
        pushSerializedRow(gate, false, rows);
      } else if (gate.op === "not") {
        pushSerializedRow(gate.gate, true, rows);
      }
    }
    return rows.length > 0 ? rows : [newEditableListenerConditionRow()];
  }
  if (condition.op === "not") {
    pushSerializedRow(condition.gate, true, rows);
    return rows;
  }
  pushSerializedRow(condition, false, rows);
  return rows;
}

export function serializeEditableListenerConditionRows(
  rows: EditableListenerConditionRow[],
  document: StoryGraphDocument,
): ListenerStateCondition | null {
  const gates = rows
    .map((row) => {
      const key = row.key.trim();
      if (!key) {
        return null;
      }
      const valueType = resolveGateValueType(document, row.path, key);
      const parsedValue = coerceGateValueInput(row.value, valueType);
      const eq = {
        op: "eq" as const,
        source: row.path === "flag" ? ("flag" as const) : ("attribute" as const),
        key,
        value: parsedValue,
      };
      if (row.operator === "notEquals") {
        return { op: "not" as const, gate: eq };
      }
      return eq;
    })
    .filter((gate): gate is ListenerStateCondition => gate != null);

  if (gates.length === 0) {
    return null;
  }
  if (gates.length === 1) {
    return gates[0]!;
  }
  return { op: "and", gates };
}