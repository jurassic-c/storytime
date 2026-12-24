import type { StoryDocument } from "./story-document.js";
import {
  rewriteLiveSetListenersInBeat,
  rewriteMoveCharacterStepsInBeat,
  rewriteBeatListenersInDocument,
  rewriteSceneRulesInDocument,
} from "./live-set-rename-refs.js";

export function renameSetId(
  document: StoryDocument,
  oldId: string,
  newId: string,
): StoryDocument {
  if (oldId === newId) {
    return document;
  }

  const sets = document.libraries.sets ?? [];
  if (!sets.some((set) => set.id === oldId)) {
    return document;
  }
  if (sets.some((set) => set.id === newId)) {
    return document;
  }

  const withStructuralIds = {
    ...document,
    libraries: {
      ...document.libraries,
      sets: sets.map((set) => (set.id === oldId ? { ...set, id: newId } : set)),
    },
    beats: document.beats.map((beat) => {
      let next = rewriteChangeActiveSetBeatSetId(beat, oldId, newId);
      next = rewriteSetScopedReactionRefsInBeat(next, oldId, newId);
      next = rewriteMoveCharacterStepsInBeat(next, (step) =>
        step.setId === oldId ? { ...step, setId: newId } : step,
      );
      return rewriteLiveSetListenersInBeat(next, (listener) => {
        if (listener.when?.setId !== oldId) {
          return listener;
        }
        return {
          ...listener,
          when: { ...listener.when, setId: newId },
        };
      });
    }),
    scenes: document.scenes.map((scene) => ({
      ...scene,
      attachedSetIds: (scene.attachedSetIds ?? []).map((id) =>
        id === oldId ? newId : id,
      ),
      activeSetId:
        scene.activeSetId != null && scene.activeSetId === oldId
          ? newId
          : scene.activeSetId,
      characterSetPlayStart: rekeyPlayStartSetId(
        scene.characterSetPlayStart,
        oldId,
        newId,
      ),
    })),
  };

  const mapSetWhen = (listener: import("./live-set-listeners.js").LiveSetListener) => {
    if (listener.when?.setId !== oldId) {
      return listener;
    }
    return {
      ...listener,
      when: { ...listener.when, setId: newId },
    };
  };

  const withSceneRules = rewriteSceneRulesInDocument(withStructuralIds, mapSetWhen);
  return rewriteBeatListenersInDocument(withSceneRules, mapSetWhen);
}

function rewriteChangeActiveSetBeatSetId(
  beat: StoryDocument["beats"][number],
  oldId: string,
  newId: string,
): StoryDocument["beats"][number] {
  if (beat.kind !== "changeActiveSet" || beat.body == null || typeof beat.body !== "object") {
    return beat;
  }
  const body = beat.body as { setId?: string };
  if (body.setId !== oldId) {
    return beat;
  }
  return {
    ...beat,
    body: { ...body, setId: newId },
  };
}

function rewriteSetScopedReactionRefsInBeat(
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
      reaction.when?.setId === oldId
        ? { ...reaction.when, setId: newId }
        : reaction.when;
    if (nextWhen !== reaction.when) {
      reactionChanged = true;
    }

    const nextDo = reaction.do.map((action) => {
      if (
        (action.op === "enterSet" ||
          action.op === "leaveSet" ||
          action.op === "moveCharacterToLocation") &&
        action.setId === oldId
      ) {
        reactionChanged = true;
        return { ...action, setId: newId };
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

function rekeyPlayStartSetId(
  playStart: StoryDocument["scenes"][number]["characterSetPlayStart"],
  oldId: string,
  newId: string,
): StoryDocument["scenes"][number]["characterSetPlayStart"] {
  if (!playStart) {
    return playStart;
  }
  const next: NonNullable<typeof playStart> = {};
  for (const [characterId, bySet] of Object.entries(playStart)) {
    const nextBySet: Record<string, (typeof bySet)[string]> = {};
    for (const [setId, entry] of Object.entries(bySet)) {
      const key = setId === oldId ? newId : setId;
      nextBySet[key] = entry;
    }
    next[characterId] = nextBySet;
  }
  return next;
}