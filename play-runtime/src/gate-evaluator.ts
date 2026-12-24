import type { GateExpression } from "@storytime/schema";

import { resolveAttributePath } from "./attribute-path-resolver.js";
import type { LiveState } from "./live-state-bootstrap.js";

export const DEFAULT_GATE_FAILURE_REASON = "Unavailable — gate not satisfied";

function readNumericAtPath(state: LiveState, path: string): number | null {
  const value = resolveAttributePath(state.attributes, path);
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function evaluateGateExpression(
  expression: GateExpression,
  state: LiveState,
): boolean {
  switch (expression.op) {
    case "eq": {
      if (!expression.key || !expression.source) {
        return false;
      }
      if (expression.source === "flag") {
        const live = state.flags.get(expression.key);
        return live === expression.value;
      }
      const live = resolveAttributePath(state.attributes, expression.key);
      return live === expression.value;
    }
    case "gt": {
      if (!expression.key) {
        return false;
      }
      const live = readNumericAtPath(state, expression.key);
      const threshold =
        typeof expression.value === "number" ? expression.value : Number(expression.value);
      return live != null && Number.isFinite(threshold) && live > threshold;
    }
    case "hasObject": {
      if (!expression.objectId) {
        return false;
      }
      const count = state.inventory.get(expression.objectId) ?? 0;
      return count > 0;
    }
    case "and":
      return (expression.gates ?? []).every((gate) => evaluateGateExpression(gate, state));
    case "or":
      return (expression.gates ?? []).some((gate) => evaluateGateExpression(gate, state));
    case "not":
      return expression.gate
        ? !evaluateGateExpression(expression.gate, state)
        : false;
    default:
      return false;
  }
}

export function evaluateEdgeAvailable(
  edge: { gates?: GateExpression[] },
  state: LiveState,
): { available: boolean; reason?: string } {
  const gates = edge.gates ?? [];
  if (gates.length === 0) {
    return { available: true };
  }
  const available = gates.every((gate) => evaluateGateExpression(gate, state));
  return available
    ? { available: true }
    : { available: false, reason: DEFAULT_GATE_FAILURE_REASON };
}

export function evaluateEnterGates(
  enterGates: GateExpression[] | undefined,
  state: LiveState,
): boolean {
  if (!enterGates || enterGates.length === 0) {
    return true;
  }
  return enterGates.every((gate) => evaluateGateExpression(gate, state));
}