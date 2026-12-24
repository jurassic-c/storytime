import type { StoryDocument } from "@storytime/schema";

import type { EntityAttributeObject, LiveAttributeTree } from "./live-state-bootstrap.js";

function emptyDefinitions() {
  return { story: [], act: [], scene: [], beat: [], character: [], location: [] };
}

function entityName(entity: { name?: string; title?: string }): string {
  const name = typeof entity.name === "string" ? entity.name.trim() : "";
  if (name.length > 0) {
    return name;
  }
  const title = typeof entity.title === "string" ? entity.title.trim() : "";
  return title.length > 0 ? title : "";
}

function buildEntityObject(
  id: string,
  name: string,
  definitions: Array<{ machineName: string; valueType: string }>,
  values: Record<string, string | number | boolean> | undefined,
): EntityAttributeObject {
  const object: EntityAttributeObject = { id, name };
  for (const definition of definitions) {
    if (values && Object.prototype.hasOwnProperty.call(values, definition.machineName)) {
      object[definition.machineName] = values[definition.machineName]!;
    }
  }
  return object;
}

export function bootstrapLiveAttributes(document: StoryDocument): LiveAttributeTree {
  const defs = document.entityAttributeDefinitions ?? emptyDefinitions();

  const storyName =
    typeof document.title === "string" && document.title.trim().length > 0
      ? document.title.trim()
      : "Untitled story";

  const story: EntityAttributeObject = buildEntityObject(
    document.id,
    storyName,
    defs.story,
    document.storyAttributeValues ?? {},
  );

  const acts: Record<string, EntityAttributeObject> = {};
  for (const act of document.acts) {
    acts[act.id] = buildEntityObject(act.id, entityName(act), defs.act, act.attributeValues);
  }

  const scenes: Record<string, EntityAttributeObject> = {};
  for (const scene of document.scenes) {
    scenes[scene.id] = buildEntityObject(
      scene.id,
      entityName(scene),
      defs.scene,
      scene.attributeValues,
    );
  }

  const beats: Record<string, EntityAttributeObject> = {};
  for (const beat of document.beats) {
    beats[beat.id] = buildEntityObject(beat.id, entityName(beat), defs.beat, beat.attributeValues);
  }

  const characters: Record<string, EntityAttributeObject> = {};
  for (const character of document.libraries.characters ?? []) {
    characters[character.id] = buildEntityObject(
      character.id,
      entityName(character),
      defs.character,
      character.attributeValues,
    );
  }

  const locations: Record<string, EntityAttributeObject> = {};
  for (const set of document.libraries.sets ?? []) {
    for (const location of set.locations ?? []) {
      locations[location.id] = buildEntityObject(
        location.id,
        entityName(location),
        defs.location,
        location.attributeValues,
      );
    }
  }

  return { story, acts, scenes, beats, characters, locations };
}