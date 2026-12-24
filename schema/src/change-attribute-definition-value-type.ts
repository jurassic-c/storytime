import { attributeValueTypeSchema } from "./entity-attributes.js";
import type { z } from "zod";

type AttributeValueType = z.infer<typeof attributeValueTypeSchema>;
import type { StoryDocument } from "./story-document.js";

function valueCoercibleToType(
  value: unknown,
  valueType: AttributeValueType,
): string | number | boolean | null {
  switch (valueType) {
    case "string":
      return typeof value === "string" ? value : null;
    case "number":
      return typeof value === "number" && Number.isFinite(value) ? value : null;
    case "integer":
      if (typeof value === "number" && Number.isInteger(value)) {
        return value;
      }
      if (typeof value === "string" && value.trim().length > 0) {
        const parsed = Number(value);
        return Number.isInteger(parsed) ? parsed : null;
      }
      return null;
    case "boolean":
      return typeof value === "boolean" ? value : null;
    default:
      return null;
  }
}

function patchInstanceValues(
  values: Record<string, string | number | boolean> | undefined,
  machineName: string,
  newType: AttributeValueType,
): Record<string, string | number | boolean> | undefined {
  if (!values || !Object.prototype.hasOwnProperty.call(values, machineName)) {
    return values;
  }
  const current = values[machineName];
  const coerced = valueCoercibleToType(current, newType);
  const next = { ...values };
  if (coerced === null) {
    delete next[machineName];
  } else {
    next[machineName] = coerced;
  }
  return Object.keys(next).length > 0 ? next : undefined;
}

type DefinitionValueKind = "story" | "act" | "scene" | "beat" | "character" | "location";

export function changeAttributeDefinitionValueType(
  document: StoryDocument,
  kind: DefinitionValueKind,
  machineName: string,
  newType: AttributeValueType,
): StoryDocument {
  const definitions = document.entityAttributeDefinitions[kind] ?? [];
  const nextDefinitions = definitions.map((definition) =>
    definition.machineName === machineName ? { ...definition, valueType: newType } : definition,
  );

  const patchStory =
    kind === "story"
      ? {
          storyAttributeValues: patchInstanceValues(
            document.storyAttributeValues,
            machineName,
            newType,
          ),
        }
      : {};

  const patchActs =
    kind === "act"
      ? {
          acts: document.acts.map((act) => ({
            ...act,
            attributeValues: patchInstanceValues(act.attributeValues, machineName, newType),
          })),
        }
      : {};

  const patchScenes =
    kind === "scene"
      ? {
          scenes: document.scenes.map((scene) => ({
            ...scene,
            attributeValues: patchInstanceValues(scene.attributeValues, machineName, newType),
          })),
        }
      : {};

  const patchBeats =
    kind === "beat"
      ? {
          beats: document.beats.map((beat) => ({
            ...beat,
            attributeValues: patchInstanceValues(beat.attributeValues, machineName, newType),
          })),
        }
      : {};

  const patchCharacters =
    kind === "character"
      ? {
          libraries: {
            ...document.libraries,
            characters: (document.libraries.characters ?? []).map((character) => ({
              ...character,
              attributeValues: patchInstanceValues(
                character.attributeValues,
                machineName,
                newType,
              ),
            })),
          },
        }
      : {};

  const patchLocations =
    kind === "location"
      ? {
          libraries: {
            ...document.libraries,
            sets: (document.libraries.sets ?? []).map((set) => ({
              ...set,
              locations: (set.locations ?? []).map((location) => ({
                ...location,
                attributeValues: patchInstanceValues(
                  location.attributeValues,
                  machineName,
                  newType,
                ),
              })),
            })),
          },
        }
      : {};

  return {
    ...document,
    entityAttributeDefinitions: {
      ...document.entityAttributeDefinitions,
      [kind]: nextDefinitions,
    },
    ...patchStory,
    ...patchActs,
    ...patchScenes,
    ...patchBeats,
    ...patchCharacters,
    ...patchLocations,
  };
}