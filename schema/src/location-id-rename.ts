import type { StoryDocument } from "./story-document.js";
import {
  rewriteLiveSetListenersInBeat,
  rewriteMoveCharacterStepsInBeat,
  rewriteBeatListenersInDocument,
  rewriteSceneRulesInDocument,
} from "./live-set-rename-refs.js";
import { rewriteAttributePathKeysInDocument } from "./rewrite-attribute-path-keys.js";

/**
 * Rewrites non-library `locationId` refs for a given parent set.
 * Extended by later slices (play-start slots, cut overrides, moves).
 */
function rewriteCutBeatLocationOverrides(
  beat: StoryDocument["beats"][number],
  setId: string,
  oldId: string,
  newId: string,
): StoryDocument["beats"][number] {
  if (beat.kind !== "changeActiveSet" || beat.body == null || typeof beat.body !== "object") {
    return beat;
  }
  const body = beat.body as {
    setId?: string;
    characterLocationOverrides?: Record<string, string | null>;
  };
  if (body.setId !== setId) {
    return beat;
  }
  const overrides = body.characterLocationOverrides;
  if (!overrides) {
    return beat;
  }
  let changed = false;
  const nextOverrides: Record<string, string | null> = { ...overrides };
  for (const [characterId, value] of Object.entries(overrides)) {
    if (value === oldId) {
      changed = true;
      nextOverrides[characterId] = newId;
    }
  }
  if (!changed) {
    return beat;
  }
  return {
    ...beat,
    body: { ...body, characterLocationOverrides: nextOverrides },
  };
}

function rewriteMoveReactionLocationRefsInBeat(
  beat: StoryDocument["beats"][number],
  setId: string,
  oldId: string,
  newId: string,
): StoryDocument["beats"][number] {
  const reactions = beat.reactions;
  if (!reactions?.length) {
    return beat;
  }

  let changed = false;
  const nextReactions = reactions.map((reaction) => {
    let reactionChanged = false;
    const nextWhen =
      reaction.when?.locationId === oldId
        ? { ...reaction.when, locationId: newId }
        : reaction.when;
    if (nextWhen !== reaction.when) {
      reactionChanged = true;
    }

    const nextDo = reaction.do.map((action) => {
      if (
        action.op === "moveCharacterToLocation" &&
        action.setId === setId &&
        action.locationId === oldId
      ) {
        reactionChanged = true;
        return { ...action, locationId: newId };
      }
      return action;
    });

    if (!reactionChanged) {
      return reaction;
    }
    changed = true;
    return { ...reaction, when: nextWhen, do: nextDo };
  });

  if (!changed) {
    return beat;
  }
  return { ...beat, reactions: nextReactions };
}

export function rewriteLocationIdRefsInDocument(
  document: StoryDocument,
  setId: string,
  oldId: string,
  newId: string,
): StoryDocument {
  if (oldId === newId) {
    return document;
  }

  const rewriteLocationScopedBeat = (
    beat: StoryDocument["beats"][number],
  ): StoryDocument["beats"][number] => {
    let next = rewriteCutBeatLocationOverrides(beat, setId, oldId, newId);
    next = rewriteMoveReactionLocationRefsInBeat(next, setId, oldId, newId);
    next = rewriteMoveCharacterStepsInBeat(next, (step) => {
      if (
        step.op === "moveCharacterToLocation" &&
        step.setId === setId &&
        step.locationId === oldId
      ) {
        return { ...step, locationId: newId };
      }
      return step;
    });
    return rewriteLiveSetListenersInBeat(next, (listener) => {
      const when = listener.when;
      if (when?.locationId !== oldId) {
        return listener;
      }
      if (when.setId != null && when.setId !== setId) {
        return listener;
      }
      return {
        ...listener,
        when: { ...when, locationId: newId },
      };
    });
  };

  const withBeatsAndScenes = {
    ...document,
    beats: document.beats.map((beat) => rewriteLocationScopedBeat(beat)),
    scenes: document.scenes.map((scene) => {
      const playStart = scene.characterSetPlayStart;
      if (!playStart) {
        return scene;
      }
      let sceneChanged = false;
      const nextPlayStart: NonNullable<typeof playStart> = {};
      for (const [characterId, bySet] of Object.entries(playStart)) {
        const nextBySet = { ...bySet };
        const entry = bySet[setId];
        if (entry?.locationId === oldId) {
          sceneChanged = true;
          nextBySet[setId] = { ...entry, locationId: newId };
        }
        nextPlayStart[characterId] = nextBySet;
      }
      if (!sceneChanged) {
        return scene;
      }
      return { ...scene, characterSetPlayStart: nextPlayStart };
    }),
  };

  const mapLocationWhen = (listener: import("./live-set-listeners.js").LiveSetListener) => {
    const when = listener.when;
    if (when?.locationId !== oldId) {
      return listener;
    }
    if (when.setId != null && when.setId !== setId) {
      return listener;
    }
    return {
      ...listener,
      when: { ...when, locationId: newId },
    };
  };

  const withSceneRules = rewriteSceneRulesInDocument(withBeatsAndScenes, mapLocationWhen);
  return rewriteBeatListenersInDocument(withSceneRules, mapLocationWhen);
}

export function renameLocationId(
  document: StoryDocument,
  setId: string,
  oldId: string,
  newId: string,
): StoryDocument {
  if (oldId === newId) {
    return document;
  }

  const sets = document.libraries.sets ?? [];
  const parentSet = sets.find((set) => set.id === setId);
  if (!parentSet) {
    return document;
  }

  const locations = parentSet.locations ?? [];
  if (!locations.some((location) => location.id === oldId)) {
    return document;
  }
  if (locations.some((location) => location.id === newId)) {
    return document;
  }

  const withLibrary: StoryDocument = {
    ...document,
    libraries: {
      ...document.libraries,
      sets: sets.map((set) => {
        if (set.id !== setId) {
          return set;
        }
        return {
          ...set,
          locations: (set.locations ?? []).map((location) =>
            location.id === oldId ? { ...location, id: newId } : location,
          ),
        };
      }),
    },
  };

  const withRefs = rewriteLocationIdRefsInDocument(withLibrary, setId, oldId, newId);
  return rewriteAttributePathKeysInDocument(
    withRefs,
    `locations.${oldId}`,
    `locations.${newId}`,
  );
}