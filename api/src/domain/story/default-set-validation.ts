import {
  DEFAULT_SET_PATH_ENUM_CAP,
  resolveDefaultSetForAuthoring,
  type StoryDocument,
} from "@storytime/schema";

import type { ValidationIssue } from "./story-validation-service.js";
import { sceneDisplayName } from "./entity-display-name.js";

export function validateDefaultSetMergeAgreement(
  document: StoryDocument,
): ValidationIssue[] {
  const warnings: ValidationIssue[] = [];

  for (const scene of document.scenes) {
    const beatsInScene = document.beats.filter((beat) => beat.sceneId === scene.id);
    for (const beat of beatsInScene) {
      const resolution = resolveDefaultSetForAuthoring(
        document,
        scene.id,
        beat.id,
        DEFAULT_SET_PATH_ENUM_CAP,
      );
      if (resolution.status === "disagreement") {
        warnings.push({
          code: "MERGE_DEFAULT_SET_DISAGREEMENT",
          message: `${sceneDisplayName(scene)} beat “${beat.title?.trim() || beat.id}” has branches that disagree on the default set at this point.`,
          sceneId: scene.id,
          beatId: beat.id,
          path: `beats/${beat.id}`,
        });
      } else if (resolution.status === "cap_exceeded") {
        warnings.push({
          code: "DEFAULT_SET_PATH_ENUM_CAP_EXCEEDED",
          message: `${sceneDisplayName(scene)} beat “${beat.title?.trim() || beat.id}” has too many branches to verify default set agreement.`,
          sceneId: scene.id,
          beatId: beat.id,
          path: `beats/${beat.id}`,
        });
      }
    }
  }

  return warnings;
}