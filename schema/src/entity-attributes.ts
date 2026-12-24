import { z } from "zod";

export const ENTITY_ID_PATTERN = /^[a-z][a-z0-9_]*$/;

export const attributeValueTypeSchema = z.enum([
  "string",
  "integer",
  "number",
  "boolean",
]);

export const entityAttributeDefinitionSchema = z.object({
  machineName: z.string(),
  label: z.string().min(1),
  valueType: attributeValueTypeSchema,
});

export const entityAttributeDefinitionsSchema = z.object({
  story: z.array(entityAttributeDefinitionSchema).default([]),
  act: z.array(entityAttributeDefinitionSchema).default([]),
  scene: z.array(entityAttributeDefinitionSchema).default([]),
  beat: z.array(entityAttributeDefinitionSchema).default([]),
  character: z.array(entityAttributeDefinitionSchema).default([]),
  location: z.array(entityAttributeDefinitionSchema).default([]),
});

export const entityIdentitySchema = z.object({
  idOverride: z.boolean().default(false),
});

export const attributeValuesSchema = z.record(
  z.string(),
  z.union([z.string(), z.number(), z.boolean()]),
);

export function defaultEntityAttributeDefinitions(): z.infer<
  typeof entityAttributeDefinitionsSchema
> {
  return {
    story: [],
    act: [],
    scene: [],
    beat: [],
    character: [],
    location: [],
  };
}

export function snakeCaseFromLabel(label: string): string {
  const ascii = label
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/_+/g, "_");
  if (!ascii.length) {
    return "";
  }
  if (!/^[a-z]/.test(ascii)) {
    return "";
  }
  return ascii;
}

type TitleNameEntity = {
  name?: string;
  title?: string;
  identity?: { idOverride?: boolean };
};

function migrateTitleToName(entity: TitleNameEntity): void {
  const name = typeof entity.name === "string" ? entity.name.trim() : "";
  if (name.length > 0) {
    return;
  }
  const title = typeof entity.title === "string" ? entity.title.trim() : "";
  if (title.length > 0) {
    entity.name = title;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === "object" && !Array.isArray(value);
}

export function normalizeStoryDocumentInput(raw: unknown): unknown {
  if (!isRecord(raw)) {
    return raw;
  }
  const document = { ...raw };

  if (document.entityAttributeDefinitions == null) {
    document.entityAttributeDefinitions = defaultEntityAttributeDefinitions();
  }
  if (document.storyAttributeValues == null) {
    document.storyAttributeValues = {};
  }

  if (Array.isArray(document.acts)) {
    document.acts = document.acts.map((act) => {
      if (!isRecord(act)) {
        return act;
      }
      const next = { ...act };
      migrateTitleToName(next);
      if (next.identity == null) {
        next.identity = { idOverride: false };
      }
      return next;
    });
  }

  if (isRecord(document.libraries)) {
    const libraries = { ...document.libraries };
    const setsInput = libraries.sets;
    const setsArray = Array.isArray(setsInput) ? setsInput : [];
    libraries.sets = setsArray.map((set) => {
      if (!isRecord(set)) {
        return set;
      }
      const next = { ...set };
      migrateTitleToName(next);
      if (next.identity == null) {
        next.identity = { idOverride: false };
      }
      const locationsInput = next.locations;
      const locationsArray = Array.isArray(locationsInput) ? locationsInput : [];
      next.locations = locationsArray
        .filter((location): location is Record<string, unknown> => isRecord(location))
        .map((location) => {
          const normalizedLocation = { ...location };
          migrateTitleToName(normalizedLocation);
          if (normalizedLocation.identity == null) {
            normalizedLocation.identity = { idOverride: false };
          }
          if (
            normalizedLocation.attributeValues != null &&
            !isRecord(normalizedLocation.attributeValues)
          ) {
            normalizedLocation.attributeValues = undefined;
          }
          return normalizedLocation;
        });
      return next;
    });
    const charactersInput = libraries.characters;
    const charactersArray = Array.isArray(charactersInput) ? charactersInput : [];
    libraries.characters = charactersArray
      .filter((character): character is Record<string, unknown> => isRecord(character))
      .map((character) => {
        const next = { ...character };
        migrateTitleToName(next);
        if (next.identity == null) {
          next.identity = { idOverride: false };
        }
        return next;
      });
    document.libraries = libraries;
  }

  if (Array.isArray(document.scenes)) {
    document.scenes = document.scenes.map((scene) => {
      if (!isRecord(scene)) {
        return scene;
      }
      const next = { ...scene };
      migrateTitleToName(next);
      if (next.identity == null) {
        next.identity = { idOverride: false };
      }
      if (!Array.isArray(next.attachedSetIds)) {
        next.attachedSetIds = [];
      }
      if (!Array.isArray(next.attachedCharacterIds)) {
        next.attachedCharacterIds = [];
      }
      return next;
    });
  }

  if (Array.isArray(document.beats)) {
    document.beats = document.beats.map((beat) => {
      if (!isRecord(beat)) {
        return beat;
      }
      const next = { ...beat };
      migrateTitleToName(next);
      if (next.identity == null) {
        next.identity = { idOverride: false };
      }
      return next;
    });
  }

  return document;
}

export function normalizeStoryDocumentForPersist<T extends Record<string, unknown>>(
  document: T,
): T {
  const stripTitle = <E extends { title?: string }>(entities: E[]): E[] =>
    entities.map((entity) => {
      const { title: _title, ...rest } = entity as E & { title?: string };
      return rest as E;
    });

  return {
    ...document,
    acts: Array.isArray(document.acts)
      ? stripTitle(document.acts as Array<{ title?: string }>)
      : document.acts,
    scenes: Array.isArray(document.scenes)
      ? stripTitle(document.scenes as Array<{ title?: string }>)
      : document.scenes,
    beats: Array.isArray(document.beats)
      ? stripTitle(document.beats as Array<{ title?: string }>)
      : document.beats,
  };
}