import {
  ENTITY_ID_PATTERN,
  type StoryDocument,
} from "@storytime/schema";

import { validateAttributeReferences } from "./attribute-reference-index.js";
import type { ValidationIssue } from "./story-validation-service.js";

function humanNameEmpty(entity: { name?: string; title?: string }): boolean {
  const name = typeof entity.name === "string" ? entity.name.trim() : "";
  if (name.length > 0) {
    return false;
  }
  const title = typeof entity.title === "string" ? entity.title.trim() : "";
  return title.length === 0;
}

function emptyEntityNameWarning(
  kindLabel: string,
  path: string,
): ValidationIssue {
  return {
    code: "EMPTY_ENTITY_NAME",
    message: `${kindLabel} Name is empty — set a Name before play.`,
    path,
  };
}

export const RESERVED_ATTRIBUTE_MACHINE_NAMES = new Set(["name", "id"]);
export const ATTRIBUTE_MACHINE_NAME_PATTERN = ENTITY_ID_PATTERN;

type AttributeDefinition = {
  machineName: string;
  label: string;
  valueType: "string" | "integer" | "number" | "boolean";
};

function validateDefinitionMachineName(
  definition: AttributeDefinition,
  kind: string,
): ValidationIssue | null {
  if (!definition.machineName.length) {
    return {
      code: "INVALID_MACHINE_NAME",
      message: `Machine name is required for ${kind} attribute definitions.`,
      path: `entityAttributeDefinitions/${kind}`,
    };
  }
  if (RESERVED_ATTRIBUTE_MACHINE_NAMES.has(definition.machineName)) {
    return {
      code: "INVALID_MACHINE_NAME",
      message: `Machine name "${definition.machineName}" is reserved on ${kind}.`,
      path: `entityAttributeDefinitions/${kind}/${definition.machineName}`,
    };
  }
  if (!ATTRIBUTE_MACHINE_NAME_PATTERN.test(definition.machineName)) {
    return {
      code: "INVALID_MACHINE_NAME",
      message: `Machine name "${definition.machineName}" must be lowercase snake_case.`,
      path: `entityAttributeDefinitions/${kind}/${definition.machineName}`,
    };
  }
  return null;
}

function validateDefinitionsForKind(
  definitions: AttributeDefinition[],
  kind: string,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const seen = new Set<string>();
  for (const definition of definitions) {
    const invalid = validateDefinitionMachineName(definition, kind);
    if (invalid) {
      issues.push(invalid);
    }
    if (seen.has(definition.machineName)) {
      issues.push({
        code: "DUPLICATE_ATTRIBUTE_MACHINE_NAME",
        message: `More than one ${kind} field uses machine name "${definition.machineName}".`,
        path: `entityAttributeDefinitions/${kind}/${definition.machineName}`,
      });
    }
    seen.add(definition.machineName);
  }
  return issues;
}

function valueMatchesType(
  value: unknown,
  valueType: AttributeDefinition["valueType"],
): boolean {
  switch (valueType) {
    case "string":
      return typeof value === "string";
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "integer":
      return typeof value === "number" && Number.isInteger(value);
    case "boolean":
      return typeof value === "boolean";
    default:
      return false;
  }
}

function validateInstanceValues(
  definitions: AttributeDefinition[],
  values: Record<string, string | number | boolean> | undefined,
  pathPrefix: string,
): ValidationIssue[] {
  if (!values) {
    return [];
  }
  const byName = new Map(definitions.map((definition) => [definition.machineName, definition]));
  const issues: ValidationIssue[] = [];
  for (const [machineName, value] of Object.entries(values)) {
    const definition = byName.get(machineName);
    if (!definition) {
      continue;
    }
    if (!valueMatchesType(value, definition.valueType)) {
      issues.push({
        code: "ATTRIBUTE_VALUE_TYPE_MISMATCH",
        message: `Value for "${definition.label}" does not match type ${definition.valueType}.`,
        path: `${pathPrefix}/attributeValues/${machineName}`,
      });
    }
  }
  return issues;
}

export function validateEntityAttributes(document: StoryDocument): {
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
} {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  const defs = document.entityAttributeDefinitions;

  for (const kind of ["story", "act", "scene", "beat", "character", "location"] as const) {
    errors.push(...validateDefinitionsForKind(defs[kind] ?? [], kind));
  }

  errors.push(
    ...validateInstanceValues(
      defs.story ?? [],
      document.storyAttributeValues,
      "storyAttributeValues",
    ),
  );

  for (const act of document.acts) {
    errors.push(
      ...validateInstanceValues(defs.act ?? [], act.attributeValues, `acts/${act.id}`),
    );
  }
  for (const scene of document.scenes) {
    errors.push(
      ...validateInstanceValues(defs.scene ?? [], scene.attributeValues, `scenes/${scene.id}`),
    );
  }
  for (const beat of document.beats) {
    errors.push(
      ...validateInstanceValues(defs.beat ?? [], beat.attributeValues, `beats/${beat.id}`),
    );
  }

  if (document.libraries.attributes.length > 0) {
    warnings.push({
      code: "LEGACY_LIBRARY_ATTRIBUTES",
      message:
        "libraries.attributes rows are ignored for play — use entity Attributes on scenes and beats instead.",
      path: "libraries/attributes",
    });
  }

  const storyName = typeof document.title === "string" ? document.title.trim() : "";
  if (!storyName.length) {
    warnings.push(emptyEntityNameWarning("Story", "title"));
  }

  for (const act of document.acts) {
    if (humanNameEmpty(act)) {
      warnings.push(emptyEntityNameWarning("Act", `acts/${act.id}`));
    }
  }
  for (const scene of document.scenes) {
    if (humanNameEmpty(scene)) {
      warnings.push(emptyEntityNameWarning("Scene", `scenes/${scene.id}`));
    }
  }
  for (const beat of document.beats) {
    if (humanNameEmpty(beat)) {
      warnings.push(emptyEntityNameWarning("Beat", `beats/${beat.id}`));
    }
  }

  for (const set of document.libraries.sets ?? []) {
    if (humanNameEmpty(set)) {
      warnings.push(emptyEntityNameWarning("Set", `libraries/sets/${set.id}/name`));
    }
  }

  const characterDefs = defs.character ?? [];
  for (const character of document.libraries.characters ?? []) {
    if (humanNameEmpty(character)) {
      warnings.push(
        emptyEntityNameWarning("Character", `libraries/characters/${character.id}/name`),
      );
    }
    errors.push(
      ...validateInstanceValues(
        characterDefs,
        character.attributeValues,
        `libraries/characters/${character.id}`,
      ),
    );
  }

  const locationDefs = defs.location ?? [];
  for (const set of document.libraries.sets ?? []) {
    for (const location of set.locations ?? []) {
      if (humanNameEmpty(location)) {
        warnings.push(
          emptyEntityNameWarning(
            "Location",
            `libraries/sets/${set.id}/locations/${location.id}/name`,
          ),
        );
      }
      errors.push(
        ...validateInstanceValues(
          locationDefs,
          location.attributeValues,
          `libraries/sets/${set.id}/locations/${location.id}`,
        ),
      );
    }
  }

  const referenceValidation = validateAttributeReferences(document);
  errors.push(...referenceValidation.errors);
  warnings.push(...referenceValidation.warnings);

  return { errors, warnings };
}