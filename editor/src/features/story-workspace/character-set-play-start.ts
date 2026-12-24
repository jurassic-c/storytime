import type { StoryGraphDocument } from "./story-document-types.js";

export type CharacterSetPlayStartEntry = {
  present: boolean;
  locationId?: string | null;
};

export type CharacterSetPlayStartMap = Record<
  string,
  Record<string, CharacterSetPlayStartEntry>
>;

export function getScenePlayStartMap(
  document: StoryGraphDocument,
  sceneId: string,
): CharacterSetPlayStartMap | undefined {
  const scene = document.scenes.find((item) => item.id === sceneId);
  return scene?.characterSetPlayStart;
}

export function isCharacterPresentOnSetAtPlayStart(
  document: StoryGraphDocument,
  sceneId: string,
  characterId: string,
  setId: string,
): boolean {
  const entry = getScenePlayStartMap(document, sceneId)?.[characterId]?.[setId];
  return entry?.present === true;
}

export function getCharacterSetPlayStartLocationId(
  document: StoryGraphDocument,
  sceneId: string,
  characterId: string,
  setId: string,
): string | undefined {
  const entry = getScenePlayStartMap(document, sceneId)?.[characterId]?.[setId];
  const locationId = entry?.locationId;
  if (typeof locationId !== "string" || !locationId.length) {
    return undefined;
  }
  return locationId;
}

function entryWithoutLocation(
  entry: CharacterSetPlayStartEntry,
): CharacterSetPlayStartEntry {
  const { locationId: _removed, ...rest } = entry;
  return rest;
}

function normalizePresentEntry(
  locationId: string | null | undefined,
): CharacterSetPlayStartEntry {
  const trimmed =
    typeof locationId === "string" && locationId.trim().length ? locationId.trim() : undefined;
  if (trimmed) {
    return { present: true, locationId: trimmed };
  }
  return { present: true };
}

function sceneWithPlayStart(
  scene: StoryGraphDocument["scenes"][number],
  playStart: CharacterSetPlayStartMap | undefined,
): StoryGraphDocument["scenes"][number] {
  if (!playStart || Object.keys(playStart).length === 0) {
    const { characterSetPlayStart: _removed, ...rest } = scene;
    return rest;
  }
  return { ...scene, characterSetPlayStart: playStart };
}

function updateScenePlayStart(
  document: StoryGraphDocument,
  sceneId: string,
  updater: (current: CharacterSetPlayStartMap) => CharacterSetPlayStartMap | undefined,
): StoryGraphDocument {
  const scene = document.scenes.find((item) => item.id === sceneId);
  if (!scene) {
    return document;
  }
  const current = { ...(scene.characterSetPlayStart ?? {}) };
  const next = updater(current);
  const nextScene = sceneWithPlayStart(scene, next);
  return {
    ...document,
    scenes: document.scenes.map((item) => (item.id === sceneId ? nextScene : item)),
  };
}

export function setCharacterSetPlayStartPresence(
  document: StoryGraphDocument,
  sceneId: string,
  characterId: string,
  setId: string,
  present: boolean,
): StoryGraphDocument {
  const trimmedCharacterId = characterId.trim();
  const trimmedSetId = setId.trim();
  if (!trimmedCharacterId.length || !trimmedSetId.length) {
    return document;
  }

  return updateScenePlayStart(document, sceneId, (current) => {
    const bySet = { ...(current[trimmedCharacterId] ?? {}) };
    if (!present) {
      delete bySet[trimmedSetId];
      const next = { ...current };
      if (Object.keys(bySet).length === 0) {
        delete next[trimmedCharacterId];
      } else {
        next[trimmedCharacterId] = bySet;
      }
      return Object.keys(next).length ? next : undefined;
    }

    const prior = bySet[trimmedSetId];
    bySet[trimmedSetId] = normalizePresentEntry(prior?.locationId);
    return { ...current, [trimmedCharacterId]: bySet };
  });
}

export function setCharacterSetPlayStartLocation(
  document: StoryGraphDocument,
  sceneId: string,
  characterId: string,
  setId: string,
  locationId: string | null | undefined,
): StoryGraphDocument {
  const trimmedCharacterId = characterId.trim();
  const trimmedSetId = setId.trim();
  if (!trimmedCharacterId.length || !trimmedSetId.length) {
    return document;
  }

  const trimmedLocationId =
    typeof locationId === "string" && locationId.trim().length ? locationId.trim() : null;

  return updateScenePlayStart(document, sceneId, (current) => {
    const bySet = { ...(current[trimmedCharacterId] ?? {}) };
    const entry = bySet[trimmedSetId];
    if (!entry || entry.present !== true) {
      return current;
    }

    if (!trimmedLocationId) {
      bySet[trimmedSetId] = entryWithoutLocation(entry);
    } else {
      bySet[trimmedSetId] = { present: true, locationId: trimmedLocationId };
    }
    return { ...current, [trimmedCharacterId]: bySet };
  });
}

export function ensurePlayStartDefaultsForAttachment(
  document: StoryGraphDocument,
  sceneId: string,
): StoryGraphDocument {
  const scene = document.scenes.find((item) => item.id === sceneId);
  if (!scene) {
    return document;
  }
  return document;
}

export function prunePlayStartForDetachedCharacter(
  document: StoryGraphDocument,
  sceneId: string,
  characterId: string,
): StoryGraphDocument {
  return updateScenePlayStart(document, sceneId, (current) => {
    if (!(characterId in current)) {
      return Object.keys(current).length ? current : undefined;
    }
    const next = { ...current };
    delete next[characterId];
    return Object.keys(next).length ? next : undefined;
  });
}

export function prunePlayStartForDetachedSet(
  document: StoryGraphDocument,
  sceneId: string,
  setId: string,
): StoryGraphDocument {
  return updateScenePlayStart(document, sceneId, (current) => {
    let changed = false;
    const next: CharacterSetPlayStartMap = {};
    for (const [characterId, bySet] of Object.entries(current)) {
      if (!(setId in bySet)) {
        next[characterId] = bySet;
        continue;
      }
      changed = true;
      const nextBySet = { ...bySet };
      delete nextBySet[setId];
      if (Object.keys(nextBySet).length) {
        next[characterId] = nextBySet;
      }
    }
    if (!changed) {
      return Object.keys(current).length ? current : undefined;
    }
    return Object.keys(next).length ? next : undefined;
  });
}