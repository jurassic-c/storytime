import type { LiveAttributeTree } from "./live-state-bootstrap.js";

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === "object" && !Array.isArray(value);
}

function stepFromRoot(tree: LiveAttributeTree, segment: string): unknown {
  if (segment === "story") {
    return tree.story;
  }
  if (
    segment === "acts" ||
    segment === "scenes" ||
    segment === "beats" ||
    segment === "characters" ||
    segment === "locations"
  ) {
    return tree[segment];
  }
  return undefined;
}

export function resolveAttributePath(tree: LiveAttributeTree, path: string): unknown {
  const segments = path.split(".").filter((segment) => segment.length > 0);
  if (segments.length === 0) {
    return undefined;
  }

  let current: unknown = tree;
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index]!;
    if (current === tree) {
      const next = stepFromRoot(tree, segment);
      if (next === undefined) {
        return undefined;
      }
      current = next;
      continue;
    }
    if (!isRecord(current)) {
      return undefined;
    }
    if (!Object.prototype.hasOwnProperty.call(current, segment)) {
      return undefined;
    }
    current = current[segment];
  }
  return current;
}

export function setAttributePath(
  tree: LiveAttributeTree,
  path: string,
  value: unknown,
): boolean {
  const segments = path.split(".").filter((segment) => segment.length > 0);
  if (segments.length < 2) {
    return false;
  }
  const field = segments[segments.length - 1]!;
  const containerSegments = segments.slice(0, -1);

  let current: unknown = tree;
  for (let index = 0; index < containerSegments.length; index += 1) {
    const segment = containerSegments[index]!;
    if (current === tree) {
      const next = stepFromRoot(tree, segment);
      if (next === undefined) {
        return false;
      }
      current = next;
      continue;
    }
    if (!isRecord(current) || !Object.prototype.hasOwnProperty.call(current, segment)) {
      return false;
    }
    current = current[segment];
  }

  if (!isRecord(current)) {
    return false;
  }
  current[field] = value as string | number | boolean;
  return true;
}