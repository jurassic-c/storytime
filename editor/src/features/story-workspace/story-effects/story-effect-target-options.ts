import type { StoryDocument } from "@storytime/schema";

export type EffectTargetOption = {
  id: string;
  label: string;
  key: string;
  valueType: "numeric" | "boolean" | "any";
};

function sceneAttributeOptions(document: StoryDocument): EffectTargetOption[] {
  const defs = document.entityAttributeDefinitions.scene ?? [];
  const options: EffectTargetOption[] = [];
  for (const scene of document.scenes) {
    const sceneLabel = scene.name ?? scene.title ?? scene.id;
    for (const definition of defs) {
      const valueType =
        definition.valueType === "boolean"
          ? "boolean"
          : definition.valueType === "string"
            ? "any"
            : "numeric";
      options.push({
        id: `scene:${scene.id}:${definition.machineName}`,
        label: `Scene · ${sceneLabel} · ${definition.label ?? definition.machineName}`,
        key: `scenes.${scene.id}.${definition.machineName}`,
        valueType,
      });
    }
  }
  return options;
}

function characterAttributeOptions(document: StoryDocument): EffectTargetOption[] {
  const defs = document.entityAttributeDefinitions.character ?? [];
  const options: EffectTargetOption[] = [];
  for (const character of document.libraries.characters ?? []) {
    const name =
      typeof character.name === "string" && character.name.length > 0
        ? character.name
        : character.id;
    for (const definition of defs) {
      const valueType =
        definition.valueType === "boolean"
          ? "boolean"
          : definition.valueType === "string"
            ? "any"
            : "numeric";
      options.push({
        id: `char:${character.id}:${definition.machineName}`,
        label: `Character · ${name} · ${definition.label ?? definition.machineName}`,
        key: `characters.${character.id}.${definition.machineName}`,
        valueType,
      });
    }
  }
  return options;
}

function locationAttributeOptions(document: StoryDocument): EffectTargetOption[] {
  const defs = document.entityAttributeDefinitions.location ?? [];
  const options: EffectTargetOption[] = [];
  for (const set of document.libraries.sets ?? []) {
    const setLabel = set.name ?? set.id;
    for (const location of set.locations ?? []) {
      const locationLabel =
        typeof location.name === "string" && location.name.length > 0
          ? location.name
          : location.id;
      for (const definition of defs) {
        const valueType =
          definition.valueType === "boolean"
            ? "boolean"
            : definition.valueType === "string"
              ? "any"
              : "numeric";
        options.push({
          id: `location:${location.id}:${definition.machineName}`,
          label: `Location · ${setLabel} · ${locationLabel} · ${definition.label ?? definition.machineName}`,
          key: `locations.${location.id}.${definition.machineName}`,
          valueType,
        });
      }
    }
  }
  return options;
}

function storyAttributeOptions(document: StoryDocument): EffectTargetOption[] {
  const defs = document.entityAttributeDefinitions.story ?? [];
  return defs.map((definition) => {
    const valueType =
      definition.valueType === "boolean"
        ? "boolean"
        : definition.valueType === "string"
          ? "any"
          : "numeric";
    return {
      id: `story:${definition.machineName}`,
      label: `Story · ${definition.label ?? definition.machineName}`,
      key: `story.${definition.machineName}`,
      valueType,
    };
  });
}

function flagOptions(document: StoryDocument): EffectTargetOption[] {
  return (document.libraries.flags ?? [])
    .map((entry) => {
      if (!entry || typeof entry !== "object") {
        return null;
      }
      const key = (entry as { key?: string }).key;
      if (!key) {
        return null;
      }
      const initial = (entry as { initial?: unknown }).initial;
      const valueType = typeof initial === "boolean" ? "boolean" : "numeric";
      return {
        id: `flag:${key}`,
        label: `Flag · ${key}`,
        key,
        valueType,
      } satisfies EffectTargetOption;
    })
    .filter((option): option is EffectTargetOption => option != null);
}

export function allAttributeTargetOptions(document: StoryDocument): EffectTargetOption[] {
  return [
    ...storyAttributeOptions(document),
    ...sceneAttributeOptions(document),
    ...characterAttributeOptions(document),
    ...locationAttributeOptions(document),
  ];
}

export function numericEffectTargets(document: StoryDocument): EffectTargetOption[] {
  return [
    ...flagOptions(document).filter((option) => option.valueType === "numeric"),
    ...allAttributeTargetOptions(document).filter((option) => option.valueType === "numeric"),
  ];
}

export function booleanEffectTargets(document: StoryDocument): EffectTargetOption[] {
  return [
    ...flagOptions(document).filter((option) => option.valueType === "boolean"),
    ...allAttributeTargetOptions(document).filter((option) => option.valueType === "boolean"),
  ];
}

export function objectOptions(document: StoryDocument): Array<{ id: string; label: string }> {
  return (document.libraries.objects ?? [])
    .map((entry) => {
      if (!entry || typeof entry !== "object") {
        return null;
      }
      const id = (entry as { id?: string }).id;
      if (!id) {
        return null;
      }
      const label =
        typeof (entry as { name?: string }).name === "string"
          ? (entry as { name: string }).name
          : id;
      return { id, label };
    })
    .filter((item): item is { id: string; label: string } => item != null);
}