import { readLiveSetBody, readMoveCharacterBody } from "@storytime/schema";

import { sceneDisplayName } from "./entity-display-name.js";
import type { StoryGraphDocument } from "./story-document-types.js";

export type LocationUsageKind =
  | "presence-slot"
  | "change-active-set-override"
  | "move-reaction"
  | "location-enter-listener"
  | "move-step"
  | "live-set-location-listener";

export type LocationUsageEntry = {
  kind: LocationUsageKind;
  summary: string;
};

export function collectLocationUsages(
  document: StoryGraphDocument,
  setId: string,
  locationId: string,
): LocationUsageEntry[] {
  const usages: LocationUsageEntry[] = [];

  for (const scene of document.scenes) {
    const playStart = scene.characterSetPlayStart;
    if (playStart) {
      for (const [characterId, bySet] of Object.entries(playStart)) {
        const entry = bySet[setId];
        if (entry?.locationId !== locationId) {
          continue;
        }
        usages.push({
          kind: "presence-slot",
          summary: `${sceneDisplayName(scene)} · play-start slot for character "${characterId}"`,
        });
      }
    }
  }

  for (const beat of document.beats) {
    if (beat.kind !== "changeActiveSet") {
      continue;
    }
    const body = beat.body as {
      setId?: string;
      characterLocationOverrides?: Record<string, string | null>;
    } | undefined;
    if (body?.setId !== setId) {
      continue;
    }
    const overrides = body.characterLocationOverrides ?? {};
    for (const [characterId, overrideLocationId] of Object.entries(overrides)) {
      if (overrideLocationId !== locationId) {
        continue;
      }
      const scene = document.scenes.find((item) => item.id === beat.sceneId);
      usages.push({
        kind: "change-active-set-override",
        summary: `${scene ? sceneDisplayName(scene) : beat.sceneId} · ${beat.title ?? beat.id} · override for "${characterId}"`,
      });
    }
  }

  for (const beat of document.beats) {
    const scene = document.scenes.find((item) => item.id === beat.sceneId);
    const sceneLabel = scene ? sceneDisplayName(scene) : beat.sceneId;

    if (beat.kind === "moveCharacter") {
      const { steps } = readMoveCharacterBody(beat);
      for (const step of steps) {
        if (
          step.op === "moveCharacterToLocation" &&
          step.setId === setId &&
          step.locationId === locationId
        ) {
          usages.push({
            kind: "move-step",
            summary: `${sceneLabel} · ${beat.title ?? beat.id} · move step for "${step.characterId}"`,
          });
        }
      }
    }

    if (beat.kind === "liveSet") {
      const { listeners } = readLiveSetBody(beat);
      for (const listener of listeners) {
        const when = listener.when;
        if (
          listener.on === "characterEnteredSetLocation" &&
          when?.locationId === locationId &&
          (when.setId == null || when.setId === setId)
        ) {
          usages.push({
            kind: "live-set-location-listener",
            summary: `${sceneLabel} · ${beat.title ?? beat.id} · Live Set listener (character enters location)`,
          });
        }
      }
    }

    for (const reaction of beat.reactions ?? []) {
      for (const action of reaction.do) {
        if (
          action.op === "moveCharacterToLocation" &&
          action.setId === setId &&
          action.locationId === locationId
        ) {
          usages.push({
            kind: "move-reaction",
            summary: `${sceneLabel} · ${beat.title ?? beat.id} · move for "${action.characterId}"`,
          });
        }
      }
      if (
        reaction.on === "characterEnteredSetLocation" &&
        reaction.when?.locationId === locationId
      ) {
        usages.push({
          kind: "location-enter-listener",
          summary: `${sceneLabel} · ${beat.title ?? beat.id} · Character enters location listener`,
        });
      }
    }
  }

  return usages;
}