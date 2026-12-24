import { ENTITY_ID_PATTERN, type StoryDocument } from "@storytime/schema";

import type { ValidationIssue } from "./story-validation-service.js";

export function validateLocationLibrary(document: StoryDocument): ValidationIssue[] {
  const warnings: ValidationIssue[] = [];
  const sets = document.libraries.sets ?? [];
  const locationIdToSets = new Map<string, Set<string>>();

  for (const set of sets) {
    const seen = new Set<string>();
    for (const location of set.locations ?? []) {
      if (!ENTITY_ID_PATTERN.test(location.id)) {
        warnings.push({
          code: "INVALID_ENTITY_ID",
          message: `Location ID "${location.id}" is not a valid snake_case identifier.`,
          setId: set.id,
          locationId: location.id,
          path: `libraries/sets/${set.id}/locations/${location.id}/id`,
        });
      }
      if (seen.has(location.id)) {
        warnings.push({
          code: "DUPLICATE_LOCATION_ID",
          message: `More than one location on set "${set.id}" uses ID "${location.id}".`,
          setId: set.id,
          locationId: location.id,
          path: `libraries/sets/${set.id}/locations/${location.id}/id`,
        });
      }
      seen.add(location.id);

      const owners = locationIdToSets.get(location.id) ?? new Set<string>();
      owners.add(set.id);
      locationIdToSets.set(location.id, owners);

      const displayName = location.name?.trim() ?? "";
      if (!displayName.length) {
        warnings.push({
          code: "EMPTY_ENTITY_NAME",
          message: `Location "${location.id}" on set "${set.id}" has no name yet.`,
          setId: set.id,
          locationId: location.id,
          path: `libraries/sets/${set.id}/locations/${location.id}/name`,
        });
      }
    }
  }

  for (const [locationId, ownerSets] of locationIdToSets) {
    if (ownerSets.size < 2) {
      continue;
    }
    const uniqueSets = [...ownerSets];
    warnings.push({
      code: "DUPLICATE_LOCATION_ID_ACROSS_SETS",
      message: `Location id "${locationId}" appears on more than one set (${uniqueSets.join(", ")}). Attribute paths treat location ids as story-wide.`,
      setId: uniqueSets[0],
      locationId,
      path: `libraries/sets/${uniqueSets[0]}/locations/${locationId}/id`,
    });
  }

  return warnings;
}
