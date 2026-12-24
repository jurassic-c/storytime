import type { StoryDocument } from "@storytime/schema";

import {
  isCharacterPresentOnSet,
  readLocationSlotOnSet,
  type CharacterSetStageState,
} from "./character-set-stage.js";

export type StageActionCommand =
  | { kind: "enterSet" }
  | { kind: "leaveSet" }
  | { kind: "moveToLocation"; locationId: string };

export type StageActionSelectOption = {
  value: string;
  label: string;
};

export type StageActionCharacterRow = {
  characterId: string;
  characterName: string;
  statusLabel: string;
  helperText?: string;
  options: StageActionSelectOption[];
};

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
): string {
  const set = document.libraries.sets?.find(
    (item) =>
      item != null && typeof item === "object" && (item as { id?: string }).id === setId,
  ) as {
    locations?: Array<{ id?: string; name?: string; title?: string }>;
  } | undefined;
  const location = set?.locations?.find((item) => item?.id === locationId);
  if (!location) {
    return locationId;
  }
  return location.name ?? location.title ?? locationId;
}

export function encodeStageActionValue(command: StageActionCommand): string {
  if (command.kind === "moveToLocation") {
    return `move:${command.locationId}`;
  }
  return command.kind;
}

export function decodeStageActionValue(value: string): StageActionCommand | null {
  if (value === "enterSet" || value === "leaveSet") {
    return { kind: value };
  }
  if (value.startsWith("move:")) {
    const locationId = value.slice("move:".length);
    if (locationId.length === 0) {
      return null;
    }
    return { kind: "moveToLocation", locationId };
  }
  return null;
}

export function listStageActionCharacterRows(
  document: StoryDocument,
  scene: StoryDocument["scenes"][number],
  state: CharacterSetStageState,
): StageActionCharacterRow[] {
  const activeSetId = state.runtimeActiveSetId;
  if (!activeSetId) {
    return [];
  }

  const set = document.libraries.sets?.find(
    (item) =>
      item != null && typeof item === "object" && (item as { id?: string }).id === activeSetId,
  ) as { locations?: Array<{ id?: string }> } | undefined;
  const locations = set?.locations ?? [];

  const cast = scene.attachedCharacterIds ?? [];
  const rows: StageActionCharacterRow[] = [];

  for (const characterId of cast) {
    const characterName = findCharacterName(document, characterId);
    const present = isCharacterPresentOnSet(state, characterId, activeSetId);

    if (!present) {
      rows.push({
        characterId,
        characterName,
        statusLabel: "not on this set",
        helperText: "Enter set is available because this character is not present on this set.",
        options: [{ value: "enterSet", label: "Enter set" }],
      });
      continue;
    }

    const slotId = readLocationSlotOnSet(state, characterId, activeSetId);
    const statusLabel = slotId
      ? findLocationName(document, activeSetId, slotId)
      : "On stage without a specific location";

    const options: StageActionSelectOption[] = locations
      .filter((location): location is { id: string } => typeof location?.id === "string")
      .filter((location) => location.id !== slotId)
      .map((location) => ({
        value: encodeStageActionValue({ kind: "moveToLocation", locationId: location.id }),
        label: `Move to ${findLocationName(document, activeSetId, location.id)}`,
      }));
    options.push({ value: "leaveSet", label: "Leave set" });

    rows.push({
      characterId,
      characterName,
      statusLabel,
      options,
    });
  }

  return rows;
}

export function readBeatAttributesForPlaytest(
  beat: StoryDocument["beats"][number],
): Array<{ key: string; value: string }> {
  const values = beat.attributeValues;
  if (!values || typeof values !== "object") {
    return [];
  }
  return Object.entries(values).map(([key, value]) => ({
    key,
    value: String(value),
  }));
}