import type { LiveSetListener } from "./live-set-listeners.js";
import { readLiveSetBody } from "./live-set-listeners.js";
import type { MoveStep } from "./move-timer-bodies.js";
import { readMoveCharacterBody } from "./move-timer-bodies.js";
import { readBeatListeners, readSceneRules } from "./story-listeners.js";
import type { StoryDocument } from "./story-document.js";

export function rewriteMoveCharacterStepsInBeat(
  beat: StoryDocument["beats"][number],
  rewriteStep: (step: MoveStep) => MoveStep,
): StoryDocument["beats"][number] {
  if (beat.kind !== "moveCharacter") {
    return beat;
  }
  const body = readMoveCharacterBody(beat);
  if (body.steps.length === 0) {
    return beat;
  }

  let changed = false;
  const nextSteps = body.steps.map((step) => {
    const next = rewriteStep(step);
    if (next !== step) {
      changed = true;
    }
    return next;
  });

  if (!changed) {
    return beat;
  }
  return { ...beat, body: { steps: nextSteps } };
}

export function rewriteSceneRulesInScene(
  scene: StoryDocument["scenes"][number],
  rewriteListener: (listener: LiveSetListener) => LiveSetListener,
): StoryDocument["scenes"][number] {
  const rules = readSceneRules(scene);
  if (rules.length === 0) {
    return scene;
  }

  let changed = false;
  const nextRules = rules.map((listener) => {
    const next = rewriteListener(listener);
    if (next !== listener) {
      changed = true;
    }
    return next;
  });

  if (!changed) {
    return scene;
  }
  return { ...scene, sceneRules: nextRules };
}

export function rewriteSceneRulesInDocument(
  document: StoryDocument,
  rewriteListener: (listener: LiveSetListener) => LiveSetListener,
): StoryDocument {
  let changed = false;
  const scenes = document.scenes.map((scene) => {
    const next = rewriteSceneRulesInScene(scene, rewriteListener);
    if (next !== scene) {
      changed = true;
    }
    return next;
  });
  return changed ? { ...document, scenes } : document;
}

export function rewriteBeatListenersInBeat(
  beat: StoryDocument["beats"][number],
  rewriteListener: (listener: LiveSetListener) => LiveSetListener,
): StoryDocument["beats"][number] {
  const listeners = readBeatListeners(beat);
  if (listeners.length === 0) {
    return beat;
  }

  let changed = false;
  const nextListeners = listeners.map((listener) => {
    const next = rewriteListener(listener);
    if (next !== listener) {
      changed = true;
    }
    return next;
  });

  if (!changed) {
    return beat;
  }
  return { ...beat, beatListeners: nextListeners };
}

export function rewriteBeatListenersInDocument(
  document: StoryDocument,
  rewriteListener: (listener: LiveSetListener) => LiveSetListener,
): StoryDocument {
  let changed = false;
  const beats = document.beats.map((beat) => {
    const next = rewriteBeatListenersInBeat(beat, rewriteListener);
    if (next !== beat) {
      changed = true;
    }
    return next;
  });
  return changed ? { ...document, beats } : document;
}

export function rewriteLiveSetListenersInBeat(
  beat: StoryDocument["beats"][number],
  rewriteListener: (listener: LiveSetListener) => LiveSetListener,
): StoryDocument["beats"][number] {
  if (beat.kind !== "liveSet") {
    return beat;
  }
  const body = readLiveSetBody(beat);
  if (body.listeners.length === 0) {
    return beat;
  }

  let changed = false;
  const nextListeners = body.listeners.map((listener) => {
    const next = rewriteListener(listener);
    if (next !== listener) {
      changed = true;
    }
    return next;
  });

  if (!changed) {
    return beat;
  }
  return { ...beat, body: { ...body, listeners: nextListeners } };
}