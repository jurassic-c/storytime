import type { StoryEffect } from "@storytime/schema";

import { resolveAttributePath, setAttributePath } from "./attribute-path-resolver.js";
import type { LiveState } from "./live-state-bootstrap.js";

function coerceNumeric(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return 0;
}

function readNumericAtPath(state: LiveState, key: string): number {
  if (!key.includes(".")) {
    return coerceNumeric(state.flags.get(key));
  }
  return coerceNumeric(resolveAttributePath(state.attributes, key));
}

function readBooleanAtPath(state: LiveState, key: string): boolean {
  if (!key.includes(".")) {
    return state.flags.get(key) === true;
  }
  const value = resolveAttributePath(state.attributes, key);
  return value === true;
}

function writeAtKey(state: LiveState, key: string, value: unknown): void {
  if (!key.includes(".")) {
    state.flags.set(key, value);
    return;
  }
  setAttributePath(state.attributes, key, value);
}

export function applyEffects(effects: StoryEffect[] | undefined, state: LiveState): void {
  if (!effects?.length) {
    return;
  }

  for (const effect of effects) {
    switch (effect.op) {
      case "setFlag": {
        if (!effect.key) {
          break;
        }
        state.flags.set(effect.key, effect.value);
        break;
      }
      case "setAttribute": {
        if (!effect.key) {
          break;
        }
        setAttributePath(state.attributes, effect.key, effect.value);
        break;
      }
      case "increment": {
        if (!effect.key) {
          break;
        }
        const delta = effect.delta ?? 1;
        const current = readNumericAtPath(state, effect.key);
        writeAtKey(state, effect.key, current + delta);
        break;
      }
      case "decrement": {
        if (!effect.key) {
          break;
        }
        const delta = effect.delta ?? 1;
        const current = readNumericAtPath(state, effect.key);
        writeAtKey(state, effect.key, current - delta);
        break;
      }
      case "toggle": {
        if (!effect.key) {
          break;
        }
        const current = readBooleanAtPath(state, effect.key);
        writeAtKey(state, effect.key, !current);
        break;
      }
      case "addObject": {
        if (!effect.objectId) {
          break;
        }
        const quantity = effect.quantity && effect.quantity > 0 ? effect.quantity : 1;
        const current = state.inventory.get(effect.objectId) ?? 0;
        state.inventory.set(effect.objectId, current + quantity);
        break;
      }
      default:
        break;
    }
  }
}