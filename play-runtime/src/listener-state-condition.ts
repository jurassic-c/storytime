import type { ListenerStateCondition } from "@storytime/schema";

import { evaluateGateExpression } from "./gate-evaluator.js";
import type { LiveState } from "./live-state-bootstrap.js";

export function evaluateListenerStateCondition(
  condition: ListenerStateCondition,
  state: LiveState,
): boolean {
  return evaluateGateExpression(condition, state);
}