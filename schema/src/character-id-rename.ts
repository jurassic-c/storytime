import type { StoryDocument } from "./story-document.js";
import type { LiveSetListener } from "./live-set-listeners.js";
import {
  rewriteBeatListenersInDocument,
  rewriteLiveSetListenersInBeat,
  rewriteMoveCharacterStepsInBeat,
  rewriteSceneRulesInDocument,
} from "./live-set-rename-refs.js";
import { rewriteAttributePathKeysInDocument } from "./rewrite-attribute-path-keys.js";

export function renameCharacterId(
  document: StoryDocument,
  oldId: string,
  newId: string,
): StoryDocument {
  if (oldId === newId) {
    return document;
  }

  const characters = document.libraries.characters ?? [];
  if (!characters.some((character) => character.id === oldId)) {
    return document;
  }
  if (characters.some((character) => character.id === newId)) {
    return document;
  }

  const withLibraryAndScenes: StoryDocument = {
    ...document,
    libraries: {
      ...document.libraries,
      characters: characters.map((character) =>
        character.id === oldId ? { ...character, id: newId } : character,
      ),
    },
    beats: document.beats.map((beat) => {
      let next = rekeyCutBeatOverrideCharacterId(beat, oldId, newId);
      next = rewriteEnterLeaveCharacterRefs(next, oldId, newId);
      next = rewriteMoveCharacterStepsInBeat(next, (step) =>
        step.characterId === oldId ? { ...step, characterId: newId } : step,
      );
      return rewriteLiveSetListenersInBeat(next, (listener) => {
        if (listener.when?.characterId !== oldId) {
          return listener;
        }
        return {
          ...listener,
          when: { ...listener.when, characterId: newId },
        };
      });
    }),
    scenes: document.scenes.map((scene) => ({
      ...scene,
      attachedCharacterIds: (scene.attachedCharacterIds ?? []).map((id) =>
        id === oldId ? newId : id,
      ),
      characterSetPlayStart: rekeyPlayStartCharacterId(
        scene.characterSetPlayStart,
        oldId,
        newId,
      ),
    })),
  };

  const mapCharacterWhen = (listener: LiveSetListener) => {
    if (listener.when?.characterId !== oldId) {
      return listener;
    }
    return {
      ...listener,
      when: { ...listener.when, characterId: newId },
    };
  };

  const withSceneRules = rewriteSceneRulesInDocument(withLibraryAndScenes, mapCharacterWhen);

  const withBeatListeners = rewriteBeatListenersInDocument(withSceneRules, mapCharacterWhen);

  return rewriteAttributePathKeysInDocument(
    withBeatListeners,
    `characters.${oldId}`,
    `characters.${newId}`,
  );
}

function rewriteEnterLeaveCharacterRefs(
  beat: StoryDocument["beats"][number],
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
      reaction.when?.characterId === oldId
        ? { ...reaction.when, characterId: newId }
        : reaction.when;
    if (nextWhen !== reaction.when) {
      reactionChanged = true;
    }

    const nextDo = reaction.do.map((action) => {
      if (
        (action.op === "enterSet" ||
          action.op === "leaveSet" ||
          action.op === "moveCharacterToLocation") &&
        action.characterId === oldId
      ) {
        reactionChanged = true;
        return { ...action, characterId: newId };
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

function rekeyPlayStartCharacterId(
  playStart: StoryDocument["scenes"][number]["characterSetPlayStart"],
  oldId: string,
  newId: string,
): StoryDocument["scenes"][number]["characterSetPlayStart"] {
  if (!playStart || !(oldId in playStart)) {
    return playStart;
  }
  const next = { ...playStart };
  next[newId] = next[oldId]!;
  delete next[oldId];
  return next;
}

function rekeyCutBeatOverrideCharacterId(
  beat: StoryDocument["beats"][number],
  oldId: string,
  newId: string,
): StoryDocument["beats"][number] {
  if (beat.kind !== "changeActiveSet" || beat.body == null || typeof beat.body !== "object") {
    return beat;
  }
  const body = beat.body as {
    characterLocationOverrides?: Record<string, string | null>;
  };
  const overrides = body.characterLocationOverrides;
  if (!overrides || !(oldId in overrides)) {
    return beat;
  }
  const nextOverrides = { ...overrides };
  nextOverrides[newId] = nextOverrides[oldId]!;
  delete nextOverrides[oldId];
  return {
    ...beat,
    body: { ...body, characterLocationOverrides: nextOverrides },
  };
}