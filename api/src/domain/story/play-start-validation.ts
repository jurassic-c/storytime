import type { StoryDocument } from "@storytime/schema";

import type { ValidationIssue } from "./story-validation-service.js";
import { sceneDisplayName } from "./entity-display-name.js";

function locationIdsOnSet(document: StoryDocument, setId: string): Set<string> {
  const set = document.libraries.sets?.find((item) => item.id === setId);
  const ids = new Set<string>();
  for (const location of set?.locations ?? []) {
    ids.add(location.id);
  }
  return ids;
}

export function validateCharacterSetPlayStart(
  document: StoryDocument,
): ValidationIssue[] {
  const warnings: ValidationIssue[] = [];
  const attachedSetsByScene = new Map(
    document.scenes.map((scene) => [scene.id, new Set(scene.attachedSetIds ?? [])]),
  );

  for (const scene of document.scenes) {
    const attachedSets = attachedSetsByScene.get(scene.id) ?? new Set<string>();
    const playStart = scene.characterSetPlayStart;
    if (!playStart) {
      continue;
    }
    for (const [characterId, bySet] of Object.entries(playStart)) {
      for (const [setId, entry] of Object.entries(bySet)) {
        if (!attachedSets.has(setId)) {
          warnings.push({
            code: "DANGLING_SET_ON_SCENE",
            message: `${sceneDisplayName(scene)} play-start references set "${setId}" that is not attached to this scene.`,
            sceneId: scene.id,
            setId,
            characterId,
            path: `scenes/${scene.id}/characterSetPlayStart/${characterId}/${setId}`,
          });
          continue;
        }

        const locationId = entry.locationId;
        if (locationId == null || locationId === "") {
          continue;
        }

        if (entry.present !== true) {
          warnings.push({
            code: "SLOT_WITHOUT_PRESENCE",
            message: `${sceneDisplayName(scene)} assigns location "${locationId}" for "${characterId}" on set "${setId}" without present on set.`,
            sceneId: scene.id,
            setId,
            characterId,
            locationId,
            path: `scenes/${scene.id}/characterSetPlayStart/${characterId}/${setId}/locationId`,
          });
          continue;
        }

        if (!locationIdsOnSet(document, setId).has(locationId)) {
          warnings.push({
            code: "DANGLING_LOCATION_ON_SET",
            message: `${sceneDisplayName(scene)} play-start references location "${locationId}" missing on set "${setId}".`,
            sceneId: scene.id,
            setId,
            characterId,
            locationId,
            path: `scenes/${scene.id}/characterSetPlayStart/${characterId}/${setId}/locationId`,
          });
        }
      }
    }
  }

  return warnings;
}