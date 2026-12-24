import { ENTITY_ID_PATTERN } from "@storytime/schema";

const RESERVED = new Set(["name", "id"]);

export type DefinitionValidationResult =
  | { ok: true }
  | { ok: false; message: string };

export type EntityAttributeFieldKind =
  | "story"
  | "act"
  | "scene"
  | "beat"
  | "character"
  | "location";

const KIND_LABEL: Record<EntityAttributeFieldKind, string> = {
  story: "Story",
  act: "Act",
  scene: "Scene",
  beat: "Beat",
  character: "Character",
  location: "Location",
};

export function validateNewAttributeMachineName(
  kind: EntityAttributeFieldKind,
  machineName: string,
  existingNames: string[],
): DefinitionValidationResult {
  const trimmed = machineName.trim();
  if (!trimmed.length) {
    return { ok: false, message: "Machine name is required." };
  }
  if (RESERVED.has(trimmed)) {
    return { ok: false, message: "Use lowercase letters, numbers, and underscores. name and id are reserved." };
  }
  if (!ENTITY_ID_PATTERN.test(trimmed)) {
    return {
      ok: false,
      message: "Use lowercase letters, numbers, and underscores.",
    };
  }
  if (existingNames.includes(trimmed)) {
    return {
      ok: false,
      message: `That machine name is already used on ${KIND_LABEL[kind]}.`,
    };
  }
  return { ok: true };
}

export function validateNewSceneMachineName(
  machineName: string,
  existingNames: string[],
): DefinitionValidationResult {
  return validateNewAttributeMachineName("scene", machineName, existingNames);
}