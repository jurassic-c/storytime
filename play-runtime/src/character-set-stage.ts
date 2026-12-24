import type { StoryDocument } from "@storytime/schema";

export type CharacterSetStageState = {
  runtimeActiveSetId: string | null;
  presentByCharacter: Map<string, Map<string, boolean>>;
  locationSlotByCharacter: Map<string, Map<string, string | undefined>>;
};

export type StageCastMember = {
  characterId: string;
  characterName: string;
  locationId?: string;
  locationName?: string;
};

export function createCharacterSetStageState(): CharacterSetStageState {
  return {
    runtimeActiveSetId: null,
    presentByCharacter: new Map(),
    locationSlotByCharacter: new Map(),
  };
}

export function resetCharacterSetStageState(state: CharacterSetStageState): void {
  state.runtimeActiveSetId = null;
  state.presentByCharacter.clear();
  state.locationSlotByCharacter.clear();
}

function setPresence(
  state: CharacterSetStageState,
  characterId: string,
  setId: string,
  present: boolean,
): void {
  let bySet = state.presentByCharacter.get(characterId);
  if (!bySet) {
    bySet = new Map();
    state.presentByCharacter.set(characterId, bySet);
  }
  bySet.set(setId, present);

  if (!present) {
    const slots = state.locationSlotByCharacter.get(characterId);
    slots?.delete(setId);
    if (slots?.size === 0) {
      state.locationSlotByCharacter.delete(characterId);
    }
  }
}

function setLocationSlot(
  state: CharacterSetStageState,
  characterId: string,
  setId: string,
  locationId: string | undefined,
): void {
  if (locationId == null || locationId === "") {
    const slots = state.locationSlotByCharacter.get(characterId);
    slots?.delete(setId);
    if (slots?.size === 0) {
      state.locationSlotByCharacter.delete(characterId);
    }
    return;
  }

  let bySet = state.locationSlotByCharacter.get(characterId);
  if (!bySet) {
    bySet = new Map();
    state.locationSlotByCharacter.set(characterId, bySet);
  }
  bySet.set(setId, locationId);
}

export function applyPlayStartForScene(
  document: StoryDocument,
  sceneId: string,
  state: CharacterSetStageState,
): void {
  const scene = document.scenes.find((item) => item.id === sceneId);
  if (!scene) {
    return;
  }

  state.presentByCharacter.clear();
  state.locationSlotByCharacter.clear();
  state.runtimeActiveSetId = scene.activeSetId ?? null;

  const playStart = scene.characterSetPlayStart ?? {};
  for (const [characterId, bySet] of Object.entries(playStart)) {
    for (const [setId, entry] of Object.entries(bySet)) {
      setPresence(state, characterId, setId, entry.present);
      if (entry.present && entry.locationId != null && entry.locationId !== "") {
        setLocationSlot(state, characterId, setId, entry.locationId);
      }
    }
  }
}

function findCharacterName(document: StoryDocument, characterId: string): string {
  const character = document.libraries.characters?.find(
    (item) =>
      item != null &&
      typeof item === "object" &&
      (item as { id?: string }).id === characterId,
  ) as { name?: string; title?: string } | undefined;
  return character?.name ?? character?.title ?? characterId;
}

function findLocationName(
  document: StoryDocument,
  setId: string,
  locationId: string,
): string | undefined {
  const set = document.libraries.sets?.find(
    (item) =>
      item != null && typeof item === "object" && (item as { id?: string }).id === setId,
  ) as { locations?: Array<{ id?: string; name?: string; title?: string }> } | undefined;
  const location = set?.locations?.find((item) => item?.id === locationId);
  if (!location) {
    return undefined;
  }
  return location.name ?? location.title ?? locationId;
}

export type ChangeActiveSetLocationOverrides = Record<string, string | null>;

export function applyChangeActiveSetSilent(
  state: CharacterSetStageState,
  setId: string,
  options?: {
    castCharacterIds: string[];
    locationOverrides?: ChangeActiveSetLocationOverrides;
  },
): void {
  state.runtimeActiveSetId = setId;

  const cast = options?.castCharacterIds ?? [];
  const overrides = options?.locationOverrides;
  if (!overrides || cast.length === 0) {
    return;
  }

  for (const characterId of cast) {
    if (!(characterId in overrides)) {
      continue;
    }
    const override = overrides[characterId];
    if (override === null) {
      setLocationSlot(state, characterId, setId, undefined);
    } else if (typeof override === "string" && override.length > 0) {
      setLocationSlot(state, characterId, setId, override);
    }
  }
}

export function readRuntimeActiveSetName(
  document: StoryDocument,
  state: CharacterSetStageState,
): string | null {
  const setId = state.runtimeActiveSetId;
  if (!setId) {
    return null;
  }
  const set = document.libraries.sets?.find(
    (item) =>
      item != null && typeof item === "object" && (item as { id?: string }).id === setId,
  ) as { name?: string; title?: string } | undefined;
  return set?.name ?? set?.title ?? setId;
}

export function isCharacterPresentOnSet(
  state: CharacterSetStageState,
  characterId: string,
  setId: string,
): boolean {
  return state.presentByCharacter.get(characterId)?.get(setId) === true;
}

export function readLocationSlotOnSet(
  state: CharacterSetStageState,
  characterId: string,
  setId: string,
): string | undefined {
  return state.locationSlotByCharacter.get(characterId)?.get(setId);
}

/** Returns true when presence changed (caller should emit characterEnteredSet). */
export function applyEnterSet(
  state: CharacterSetStageState,
  characterId: string,
  setId: string,
): boolean {
  if (isCharacterPresentOnSet(state, characterId, setId)) {
    return false;
  }
  setPresence(state, characterId, setId, true);
  return true;
}

/** Returns true when presence changed (caller should emit characterLeftSet). */
export function applyLeaveSet(
  state: CharacterSetStageState,
  characterId: string,
  setId: string,
): boolean {
  if (!isCharacterPresentOnSet(state, characterId, setId)) {
    return false;
  }
  setPresence(state, characterId, setId, false);
  return true;
}

export type MoveCharacterToLocationResult = {
  autoEntered: boolean;
  locationSlotChanged: boolean;
};

/** Applies move semantics (auto-enter + slot). Caller emits events after this returns. */
export function applyMoveCharacterToLocation(
  state: CharacterSetStageState,
  characterId: string,
  setId: string,
  locationId: string,
): MoveCharacterToLocationResult {
  let autoEntered = false;
  if (!isCharacterPresentOnSet(state, characterId, setId)) {
    setPresence(state, characterId, setId, true);
    autoEntered = true;
  }

  const previousSlot = readLocationSlotOnSet(state, characterId, setId);
  if (previousSlot === locationId) {
    return { autoEntered, locationSlotChanged: false };
  }

  setLocationSlot(state, characterId, setId, locationId);
  return { autoEntered, locationSlotChanged: true };
}

export function listOnStageCast(
  document: StoryDocument,
  scene: StoryDocument["scenes"][number],
  state: CharacterSetStageState,
): StageCastMember[] {
  const activeSetId = state.runtimeActiveSetId;
  if (!activeSetId) {
    return [];
  }

  const cast = scene.attachedCharacterIds ?? [];
  const members: StageCastMember[] = [];

  for (const characterId of cast) {
    const present = state.presentByCharacter.get(characterId)?.get(activeSetId) === true;
    if (!present) {
      continue;
    }
    const locationId = state.locationSlotByCharacter.get(characterId)?.get(activeSetId);
    const member: StageCastMember = {
      characterId,
      characterName: findCharacterName(document, characterId),
    };
    if (locationId) {
      member.locationId = locationId;
      member.locationName = findLocationName(document, activeSetId, locationId);
    }
    members.push(member);
  }

  return members;
}