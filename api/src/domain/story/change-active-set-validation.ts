import type { StoryDocument } from "@storytime/schema";

import type { ValidationIssue } from "./story-validation-service.js";
import { beatDisplayName } from "./entity-display-name.js";

function listLocationsOnSet(
  document: StoryDocument,
  setId: string,
): Set<string> {
  const set = document.libraries.sets?.find((item) => item.id === setId);
  const ids = new Set<string>();
  for (const location of set?.locations ?? []) {
    if (location?.id) {
      ids.add(location.id);
    }
  }
  return ids;
}

export function validateChangeActiveSetBeats(
  document: StoryDocument,
): ValidationIssue[] {
  const warnings: ValidationIssue[] = [];

  for (const beat of document.beats) {
    if (beat.kind !== "changeActiveSet") {
      continue;
    }
    const scene = document.scenes.find((item) => item.id === beat.sceneId);
    const body = beat.body as {
      setId?: string;
      characterLocationOverrides?: Record<string, string | null>;
    } | undefined;
    const setId = typeof body?.setId === "string" ? body.setId : "";
    if (!setId) {
      continue;
    }
    if (!scene || !(scene.attachedSetIds ?? []).includes(setId)) {
      warnings.push({
        code: "CHANGE_ACTIVE_SET_DANGLING_SET",
        message: `${beatDisplayName(beat)} targets a set that is not attached to this scene.`,
        beatId: beat.id,
        sceneId: beat.sceneId,
        setId,
        path: `beats/${beat.id}/body/setId`,
      });
    }

    const outgoing = document.edges.beat.filter((edge) => {
      if (edge.fromBeatId !== beat.id || edge.toBeatId == null || edge.toBeatId === "") {
        return false;
      }
      const target = document.beats.find((item) => item.id === edge.toBeatId);
      return target?.sceneId === beat.sceneId;
    });
    if (outgoing.length === 0) {
      warnings.push({
        code: "CHANGE_ACTIVE_SET_NO_OUTGOING_EDGE",
        message: `${beatDisplayName(beat)} has no next beat. Play will stop after the cut runs.`,
        beatId: beat.id,
        sceneId: beat.sceneId,
        path: `beats/${beat.id}`,
      });
    }

    if ((beat.reactions?.length ?? 0) > 0) {
      warnings.push({
        code: "CHANGE_ACTIVE_SET_REACTIONS_IGNORED",
        message: `${beatDisplayName(beat)} has reactions that play will ignore.`,
        beatId: beat.id,
        sceneId: beat.sceneId,
        path: `beats/${beat.id}/reactions`,
      });
    }

    const locationIds = listLocationsOnSet(document, setId);
    const overrides = body?.characterLocationOverrides ?? {};
    for (const [characterId, locationId] of Object.entries(overrides)) {
      if (locationId == null || locationId === "") {
        continue;
      }
      if (!locationIds.has(locationId)) {
        warnings.push({
          code: "DANGLING_LOCATION_ON_SET",
          message: `${beatDisplayName(beat)} override references a location that is not on the target set.`,
          beatId: beat.id,
          sceneId: beat.sceneId,
          setId,
          characterId,
          locationId,
          path: `beats/${beat.id}/body/characterLocationOverrides/${characterId}`,
        });
      }
    }
  }

  return warnings;
}