import type { StoryDocument } from "@storytime/schema";

import { bootstrapLiveAttributes } from "./bootstrap-live-attributes.js";

export type EntityAttributeObject = {
  id: string;
  name: string;
} & Record<string, string | number | boolean>;

export type LiveAttributeTree = {
  story: EntityAttributeObject;
  acts: Record<string, EntityAttributeObject>;
  scenes: Record<string, EntityAttributeObject>;
  beats: Record<string, EntityAttributeObject>;
  characters: Record<string, EntityAttributeObject>;
  locations: Record<string, EntityAttributeObject>;
};

export type LiveState = {
  attributes: LiveAttributeTree;
  flags: Map<string, unknown>;
  plotStates: Map<string, string>;
  inventory: Map<string, number>;
};

function readStringField(value: unknown, key: string): string | null {
  if (value == null || typeof value !== "object") {
    return null;
  }
  const field = (value as Record<string, unknown>)[key];
  return typeof field === "string" && field.length > 0 ? field : null;
}

function readInitialValue(value: unknown): unknown {
  if (value == null || typeof value !== "object") {
    return null;
  }
  return (value as Record<string, unknown>).initial ?? null;
}

export function bootstrapLiveState(document: StoryDocument): LiveState {
  const attributes = bootstrapLiveAttributes(document);
  const flags = new Map<string, unknown>();
  const plotStates = new Map<string, string>();
  const inventory = new Map<string, number>();

  for (const entry of document.libraries.flags) {
    const key = readStringField(entry, "key");
    if (!key) {
      continue;
    }
    flags.set(key, readInitialValue(entry));
  }

  for (const entry of document.libraries.plotElements) {
    const key = readStringField(entry, "key");
    const initial = readInitialValue(entry);
    if (!key || typeof initial !== "string") {
      continue;
    }
    plotStates.set(key, initial);
  }

  return { attributes, flags, plotStates, inventory };
}

export { bootstrapLiveAttributes } from "./bootstrap-live-attributes.js";