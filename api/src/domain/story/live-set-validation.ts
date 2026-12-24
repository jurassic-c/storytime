import {
  isMoveCharacterBodyPlayReady,
  isTimerBeatBodyPlayReady,
  MIGRATION_NEEDS_AUTHOR_CODE,
  reactionsRemainOnNonLiveSetBeats,
  readAuthoringMeta,
  readListenerFollowPathEdgeId,
  readListenerStateCondition,
  readLiveSetBody,
  readMoveCharacterBody,
  type LiveSetListener,
  type StoryDocument,
} from "@storytime/schema";

import { beatDisplayName } from "./entity-display-name.js";
import type { ValidationIssue } from "./story-validation-service.js";

export function validateTimerBeats(document: StoryDocument): ValidationIssue[] {
  const errors: ValidationIssue[] = [];
  for (const beat of document.beats) {
    if (beat.kind !== "timer") {
      continue;
    }
    if (isTimerBeatBodyPlayReady(beat)) {
      continue;
    }
    errors.push({
      code: "TIMER_INVALID_DURATION",
      message: "Timer beat is missing a valid duration.",
      beatId: beat.id,
      path: `beats/${beat.id}/body/durationMs`,
    });
  }
  return errors;
}

export function validateEmptyLiveSetBeats(document: StoryDocument): ValidationIssue[] {
  const warnings: ValidationIssue[] = [];
  for (const beat of document.beats) {
    if (beat.kind !== "liveSet") {
      continue;
    }
    const { listeners } = readLiveSetBody(beat);
    if (listeners.length === 0) {
      warnings.push({
        code: "EMPTY_LIVE_SET",
        message: "Live Set has no listeners yet.",
        beatId: beat.id,
        path: `beats/${beat.id}/body/listeners`,
      });
    }
  }
  return warnings;
}

function outgoingPathsFromLiveSet(
  document: StoryDocument,
  liveSetBeatId: string,
): StoryDocument["edges"]["beat"] {
  return document.edges.beat.filter((edge) => edge.fromBeatId === liveSetBeatId);
}

function normalizeListenerWhen(when: LiveSetListener["when"] | undefined): string {
  if (!when || Object.keys(when).length === 0) {
    return "{}";
  }
  const sorted = Object.keys(when)
    .sort()
    .reduce<Record<string, string>>((accumulator, key) => {
      const value = when[key as keyof typeof when];
      if (value != null) {
        accumulator[key] = String(value);
      }
      return accumulator;
    }, {});
  return JSON.stringify(sorted);
}

function hasOverlappingUnconditionedFollow(listeners: LiveSetListener[]): boolean {
  for (let index = 0; index < listeners.length; index += 1) {
    const left = listeners[index]!;
    if (!readListenerFollowPathEdgeId(left) || readListenerStateCondition(left)) {
      continue;
    }
    for (let other = index + 1; other < listeners.length; other += 1) {
      const right = listeners[other]!;
      if (!readListenerFollowPathEdgeId(right) || readListenerStateCondition(right)) {
        continue;
      }
      if (
        left.on === right.on &&
        normalizeListenerWhen(left.when) === normalizeListenerWhen(right.when)
      ) {
        return true;
      }
    }
  }
  return false;
}

export function validateLiveSetListeners(document: StoryDocument): ValidationIssue[] {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  const beatIds = new Set(document.beats.map((beat) => beat.id));

  for (const beat of document.beats) {
    if (beat.kind !== "liveSet") {
      continue;
    }
    const { listeners } = readLiveSetBody(beat);
    if (listeners.length === 0) {
      continue;
    }

    const outgoing = outgoingPathsFromLiveSet(document, beat.id);
    if (outgoing.length === 0) {
      warnings.push({
        code: "LIVE_SET_NO_OUTGOING_PATH",
        message: "Live Set has listeners but no outgoing paths on the scene graph.",
        beatId: beat.id,
        path: `beats/${beat.id}/body/listeners`,
      });
    }

    for (const listener of listeners) {
      if (listener.when?.beatId != null && !beatIds.has(listener.when.beatId)) {
        errors.push({
          code: "DANGLING_LISTENER_BEAT_FILTER",
          message: "Listener beat filter references a beat that no longer exists.",
          beatId: beat.id,
          path: `beats/${beat.id}/body/listeners/${listener.id}/when/beatId`,
        });
      }

      const followEdgeId = readListenerFollowPathEdgeId(listener);
      if (!followEdgeId) {
        continue;
      }
      const edge = document.edges.beat.find((item) => item.id === followEdgeId);
      if (!edge || edge.fromBeatId !== beat.id || !edge.toBeatId) {
        errors.push({
          code: "DANGLING_LISTENER_FOLLOW_PATH",
          message: `${beatDisplayName(beat)}: This follow path points to a path that no longer exists. Pick another path or add one on the scene graph.`,
          beatId: beat.id,
          edgeId: followEdgeId,
          path: `beats/${beat.id}/body/listeners/${listener.id}`,
        });
      }
    }

    if (hasOverlappingUnconditionedFollow(listeners)) {
      warnings.push({
        code: "OVERLAPPING_UNCONDITIONED_FOLLOW",
        message:
          "More than one listener on this Live Set would follow path on the same event without state conditions. The last listener in the list wins at play time.",
        beatId: beat.id,
        path: `beats/${beat.id}/body/listeners`,
      });
    }
  }

  return [...errors, ...warnings];
}

export function validateMoveCharacterBeats(document: StoryDocument): ValidationIssue[] {
  const errors: ValidationIssue[] = [];
  for (const beat of document.beats) {
    if (beat.kind !== "moveCharacter") {
      continue;
    }
    const { steps } = readMoveCharacterBody(beat);
    if (isMoveCharacterBodyPlayReady(steps)) {
      continue;
    }
    errors.push({
      code: "INCOMPLETE_MOVE_BODY",
      message: "Move character(s) beat needs at least one complete step.",
      beatId: beat.id,
      path: `beats/${beat.id}/body/steps`,
    });
  }
  return errors;
}

export function validateLiveSetBeatsMigration(document: StoryDocument): ValidationIssue[] {
  const errors: ValidationIssue[] = [];
  const migration = readAuthoringMeta(document)?.liveSetBeatsMigration;
  if (migration?.status === "needs_author") {
    errors.push({
      code: MIGRATION_NEEDS_AUTHOR_CODE,
      message: "Finish Live Set beat migration before Play.",
      path: "authoringMeta/liveSetBeatsMigration",
    });
    for (const leftover of migration.leftovers) {
      errors.push({
        code: leftover.code,
        message: leftover.message,
        beatId: leftover.beatId,
        path: "authoringMeta/liveSetBeatsMigration/leftovers",
      });
    }
  }
  for (const beatId of reactionsRemainOnNonLiveSetBeats(document)) {
    errors.push({
      code: "REACTIONS_ON_NON_LIVE_SET",
      message: "Reactions must live on Live Set beats after conversion.",
      beatId,
      path: `beats/${beatId}/reactions`,
    });
  }
  return errors;
}