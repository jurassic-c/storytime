import type { GateExpression } from "@storytime/schema";

import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";

export type EditableGateRow = {
  id: string;
  path: "flag" | "attribute";
  key: string;
  operator: "equals" | "notEquals";
  value: string;
};

let nextRowId = 0;
export function newEditableGateRow(): EditableGateRow {
  nextRowId += 1;
  return { id: `gate-row-${nextRowId}`, path: "flag", key: "", operator: "equals", value: "" };
}

function isEditableSimpleGate(gate: GateExpression): boolean {
  if (gate.op === "eq" && gate.source && gate.key) {
    return true;
  }
  return (
    gate.op === "not" &&
    gate.gate?.op === "eq" &&
    Boolean(gate.gate.source && gate.gate.key)
  );
}

export function splitGatesForEditor(gates: GateExpression[] | undefined): {
  editable: GateExpression[];
  passthrough: GateExpression[];
} {
  const editable: GateExpression[] = [];
  const passthrough: GateExpression[] = [];
  for (const gate of gates ?? []) {
    if (isEditableSimpleGate(gate)) {
      editable.push(gate);
    } else {
      passthrough.push(gate);
    }
  }
  return { editable, passthrough };
}

export function formatGateValueForInput(value: unknown): string {
  if (value == null) {
    return "";
  }
  if (typeof value === "boolean" || typeof value === "number") {
    return String(value);
  }
  return String(value);
}

const GATE_SCOPE_TO_DEFINITION_KEY: Record<
  string,
  "story" | "act" | "scene" | "beat" | "character" | undefined
> = {
  story: "story",
  acts: "act",
  scenes: "scene",
  beats: "beat",
  characters: "character",
};

export function resolveGateValueType(
  document: StoryGraphDocument | undefined,
  path: EditableGateRow["path"],
  key: string,
): "string" | "integer" | "number" | "boolean" | undefined {
  if (!document || !key.trim()) {
    return undefined;
  }
  if (path === "flag") {
    return undefined;
  }
  const trimmed = key.trim();
  const parts = trimmed.split(".");
  const scope = parts[0];
  // `story.<name>` has two segments; every other scope is `<scope>.<id>.<name>`.
  if (scope === "story" ? parts.length !== 2 : parts.length < 3) {
    return undefined;
  }
  const machineName = parts[parts.length - 1]!;
  const defsKey = GATE_SCOPE_TO_DEFINITION_KEY[scope!];
  if (!defsKey) {
    return undefined;
  }
  const defs = document.entityAttributeDefinitions?.[defsKey];
  if (!Array.isArray(defs)) {
    return undefined;
  }
  const match = defs.find(
    (def) =>
      def != null &&
      typeof def === "object" &&
      (def as { machineName?: string }).machineName === machineName,
  ) as { valueType?: string } | undefined;
  const valueType = match?.valueType;
  if (
    valueType === "string" ||
    valueType === "integer" ||
    valueType === "number" ||
    valueType === "boolean"
  ) {
    return valueType;
  }
  return undefined;
}

export function coerceGateValueInput(
  raw: string,
  valueType: ReturnType<typeof resolveGateValueType>,
): unknown {
  if (valueType === "string") {
    return raw;
  }
  if (valueType === "boolean") {
    if (raw === "true") {
      return true;
    }
    if (raw === "false") {
      return false;
    }
    return raw;
  }
  if (valueType === "integer" || valueType === "number") {
    if (raw.trim() === "") {
      return raw;
    }
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : raw;
  }
  if (raw === "true") {
    return true;
  }
  if (raw === "false") {
    return false;
  }
  if (raw.trim() !== "" && !Number.isNaN(Number(raw))) {
    return Number(raw);
  }
  return raw;
}

export function editableRowsFromGates(
  gates: GateExpression[] | undefined,
): { rows: EditableGateRow[]; passthrough: GateExpression[] } {
  const { editable, passthrough } = splitGatesForEditor(gates);
  const rows: EditableGateRow[] = [];
  for (const gate of editable) {
    if (gate.op === "eq" && gate.source && gate.key) {
      rows.push({
        id: newEditableGateRow().id,
        path: gate.source === "flag" ? "flag" : "attribute",
        key: gate.key,
        operator: "equals",
        value: formatGateValueForInput(gate.value),
      });
    } else if (gate.op === "not" && gate.gate?.op === "eq" && gate.gate.source && gate.gate.key) {
      rows.push({
        id: newEditableGateRow().id,
        path: gate.gate.source === "flag" ? "flag" : "attribute",
        key: gate.gate.key,
        operator: "notEquals",
        value: formatGateValueForInput(gate.gate.value),
      });
    }
  }
  if (rows.length === 0) {
    rows.push(newEditableGateRow());
  }
  return { rows, passthrough };
}

export function serializeEditableGateRows(
  rows: EditableGateRow[],
  document?: StoryGraphDocument,
  passthrough: GateExpression[] = [],
): GateExpression[] | undefined {
  const serialized = rows
    .map((row) => {
      const key = row.key.trim();
      if (!key) {
        return null;
      }
      const valueType = resolveGateValueType(document, row.path, key);
      const parsedValue = coerceGateValueInput(row.value, valueType);
      const eq: GateExpression = {
        op: "eq",
        source: row.path === "flag" ? "flag" : "attribute",
        key,
        value: parsedValue,
      };
      if (row.operator === "notEquals") {
        return { op: "not", gate: eq } satisfies GateExpression;
      }
      return eq;
    })
    .filter((gate): gate is GateExpression => gate != null);
  const merged = [...passthrough, ...serialized];
  return merged.length > 0 ? merged : undefined;
}