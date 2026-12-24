import { isPlayerOptionPath, type StoryDocument } from "@storytime/schema";

import { validateEntityAttributes } from "./entity-attribute-validation.js";
import { validateActEntityIds } from "./entity-act-id-validation.js";
import { validateBeatEntityIds } from "./entity-beat-id-validation.js";
import { validateSceneEntityIds } from "./entity-scene-id-validation.js";
import { validateSceneSetAssignments } from "./set-assignment-validation.js";
import { validateCharacterLibraryIds } from "./character-library-id-validation.js";
import { validateSceneCharacterAssignments } from "./character-assignment-validation.js";
import { validateSetLibraryIds } from "./set-library-id-validation.js";
import { validateLocationLibrary } from "./location-library-validation.js";
import { validateCharacterSetPlayStart } from "./play-start-validation.js";
import { validateChangeActiveSetBeats } from "./change-active-set-validation.js";
import { validateDefaultSetMergeAgreement } from "./default-set-validation.js";
import { validateAmbiguousBeatTraversal } from "./beat-traversal-validation.js";
import { validateEffectOpsAgainstAttributeDefs } from "./effect-op-validation.js";
import {
  validateEmptyLiveSetBeats,
  validateLiveSetBeatsMigration,
  validateLiveSetListeners,
  validateMoveCharacterBeats,
  validateTimerBeats,
} from "./live-set-validation.js";
import { validateLiveSetMultiFollowConflicts } from "./live-set-multi-follow-static-validation.js";
import {
  validateBeatListenersHosts,
  validateSceneRulesHosts,
  validateApplyEffectsOnLiveSet,
} from "./listener-host-validation.js";
import { listOrphanNarrationPaths } from "./orphan-narration-paths.js";
import { sceneDisplayName } from "./entity-display-name.js";
import { validateDuplicateListenerIds } from "./duplicate-listener-id-validation.js";
import { validateDialogBeats } from "./dialog-beat-validation.js";

export type ValidationIssue = {
  code: string;
  message: string;
  path?: string;
  beatId?: string;
  relatedBeatId?: string;
  edgeId?: string;
  attachmentId?: string;
  sceneId?: string;
  setId?: string;
  characterId?: string;
  locationId?: string;
};

export type StoryValidationResult = {
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
};

type TimerAttachmentRef = {
  beatId: string;
  attachmentId: string;
};

function timerAttachmentsOnDocument(document: StoryDocument): TimerAttachmentRef[] {
  const refs: TimerAttachmentRef[] = [];
  for (const beat of document.beats) {
    if (beat.kind !== "narration" || !beat.body || typeof beat.body !== "object") {
      continue;
    }
    const body = beat.body as { attachments?: unknown[] };
    for (const raw of body.attachments ?? []) {
      if (
        raw &&
        typeof raw === "object" &&
        (raw as { kind?: string }).kind === "timer" &&
        typeof (raw as { id?: string }).id === "string"
      ) {
        refs.push({
          beatId: beat.id,
          attachmentId: (raw as { id: string }).id,
        });
      }
    }
  }
  return refs;
}

function reactionsOnBeat(
  document: StoryDocument,
  beatId: string,
): NonNullable<StoryDocument["beats"][number]["reactions"]> {
  const beat = document.beats.find((item) => item.id === beatId);
  return beat?.reactions ?? [];
}

function storyHasStartTimerForAttachment(
  document: StoryDocument,
  attachmentId: string,
): boolean {
  for (const beat of document.beats) {
    for (const reaction of beat.reactions ?? []) {
      for (const action of reaction.do) {
        if (action.op === "startTimer" && action.attachmentId === attachmentId) {
          return true;
        }
      }
    }
  }
  return false;
}

function beatHasTimerCompletionReaction(
  document: StoryDocument,
  beatId: string,
  attachmentId: string,
): boolean {
  return reactionsOnBeat(document, beatId).some((reaction) => {
    if (reaction.on !== "timer.completed") {
      return false;
    }
    return reaction.when?.attachmentId === attachmentId;
  });
}

function beatIdSet(document: StoryDocument): Set<string> {
  return new Set(document.beats.map((beat) => beat.id));
}

function beatEdgeById(
  document: StoryDocument,
  edgeId: string,
): StoryDocument["edges"]["beat"][number] | undefined {
  return document.edges.beat.find((path) => path.id === edgeId);
}

function validateBeatPathTargets(
  document: StoryDocument,
  beatIds: Set<string>,
): ValidationIssue[] {
  const errors: ValidationIssue[] = [];

  for (const path of document.edges.beat) {
    const isOptionPath = isPlayerOptionPath(document, path);

    if (!path.toBeatId) {
      if (isOptionPath) {
        const label = path.label?.trim().length ? path.label : "option";
        errors.push({
          code: "MISSING_PATH_TARGET",
          message: `Choice option ${label} has no Goes to target.`,
          edgeId: path.id,
          beatId: path.fromBeatId,
          path: `edges/beat/${path.id}`,
        });
      }
      continue;
    }

    if (!beatIds.has(path.toBeatId)) {
      errors.push({
        code: "DANGLING_PATH_TARGET",
        message: "Path points at a missing beat.",
        edgeId: path.id,
        beatId: path.fromBeatId,
        path: `edges/beat/${path.id}`,
      });
    }
  }

  return errors;
}

function validateFollowEdgeReactions(
  document: StoryDocument,
  beatIds: Set<string>,
): ValidationIssue[] {
  const errors: ValidationIssue[] = [];

  for (const beat of document.beats) {
    for (const reaction of beat.reactions ?? []) {
      for (const action of reaction.do) {
        if (action.op !== "followEdge") {
          continue;
        }
        const edge = beatEdgeById(document, action.edgeId);
        if (!edge) {
          errors.push({
            code: "UNKNOWN_FOLLOW_EDGE",
            message: "Reaction Go to points at a missing path.",
            beatId: beat.id,
            edgeId: action.edgeId,
            path: `beats/${beat.id}/reactions`,
          });
          continue;
        }
        if (edge.fromBeatId !== beat.id) {
          errors.push({
            code: "INVALID_FOLLOW_EDGE",
            message: "Reaction Go to must use a path leaving this beat.",
            beatId: beat.id,
            edgeId: action.edgeId,
            path: `beats/${beat.id}/reactions`,
          });
        }
        if (edge.toBeatId && !beatIds.has(edge.toBeatId)) {
          errors.push({
            code: "DANGLING_PATH_TARGET",
            message: "Path points at a missing beat.",
            beatId: beat.id,
            edgeId: action.edgeId,
            path: `edges/beat/${edge.id}`,
          });
        }
      }
    }
  }

  return errors;
}

export const storyValidationService = {
  validate(document: StoryDocument): StoryValidationResult {
    const warnings: ValidationIssue[] = [];
    const beatIds = beatIdSet(document);
    const attributeValidation = validateEntityAttributes(document);
    const traversalIssues = validateAmbiguousBeatTraversal(document);
    const dialogIssues = validateDialogBeats(document);
    const errors: ValidationIssue[] = [
      ...validateBeatPathTargets(document, beatIds),
      ...traversalIssues.errors,
      ...validateMoveCharacterBeats(document),
      ...validateTimerBeats(document),
      ...validateLiveSetBeatsMigration(document),
      ...validateFollowEdgeReactions(document, beatIds),
      ...validateActEntityIds(document),
      ...validateSceneEntityIds(document),
      ...validateBeatEntityIds(document),
      ...validateSetLibraryIds(document),
      ...validateSceneSetAssignments(document),
      ...validateCharacterLibraryIds(document),
      ...validateSceneCharacterAssignments(document),
      ...attributeValidation.errors,
      ...validateEffectOpsAgainstAttributeDefs(document),
      ...validateSceneRulesHosts(document),
      ...validateBeatListenersHosts(document),
      ...validateApplyEffectsOnLiveSet(document),
      ...dialogIssues.errors,
    ];
    warnings.push(...attributeValidation.warnings);
    warnings.push(...dialogIssues.warnings);
    warnings.push(...traversalIssues.warnings);
    warnings.push(...validateLocationLibrary(document));
    warnings.push(...validateCharacterSetPlayStart(document));
    warnings.push(...validateChangeActiveSetBeats(document));
    warnings.push(...validateEmptyLiveSetBeats(document));
    errors.push(...validateLiveSetMultiFollowConflicts(document));
    const liveSetListenerIssues = validateLiveSetListeners(document);
    for (const issue of liveSetListenerIssues) {
      if (
        issue.code === "LIVE_SET_NO_OUTGOING_PATH" ||
        // Phase 14: validateLiveSetListeners may emit OVERLAPPING_UNCONDITIONED_FOLLOW.
        issue.code === "OVERLAPPING_UNCONDITIONED_FOLLOW"
      ) {
        warnings.push(issue);
      } else {
        errors.push(issue);
      }
    }
    warnings.push(...validateDefaultSetMergeAgreement(document));
    warnings.push(...validateDuplicateListenerIds(document));

    for (const scene of document.scenes) {
      if (!scene.entryBeatId) {
        continue;
      }
      const entryBeat = document.beats.find((beat) => beat.id === scene.entryBeatId);
      if (!entryBeat || entryBeat.kind !== "narration") {
        continue;
      }
      const body = entryBeat.body as { text?: string } | undefined;
      const text = typeof body?.text === "string" ? body.text.trim() : "";
      if (!text.length) {
        warnings.push({
          code: "EMPTY_ENTRY_BEAT_NARRATION",
          message: `${sceneDisplayName(scene)} entry beat has no narration text yet.`,
          beatId: entryBeat.id,
          path: `scenes/${scene.id}/entryBeatId`,
        });
      }
    }

    for (const orphanPath of listOrphanNarrationPaths(document)) {
      warnings.push({
        code: "ORPHAN_NARRATION_PATH",
        message: "Narration path is not wired to any reaction Go to.",
        edgeId: orphanPath.id,
        beatId: orphanPath.fromBeatId,
        path: `edges/beat/${orphanPath.id}`,
      });
    }

    for (const { beatId, attachmentId } of timerAttachmentsOnDocument(document)) {
      if (!beatHasTimerCompletionReaction(document, beatId, attachmentId)) {
        warnings.push({
          code: "ORPHAN_TIMER_COMPLETION",
          message: "Timer has no completion reaction on this beat.",
          beatId,
          attachmentId,
          path: `beats/${beatId}/body/attachments/${attachmentId}`,
        });
      }
      if (!storyHasStartTimerForAttachment(document, attachmentId)) {
        warnings.push({
          code: "TIMER_NEVER_STARTED",
          message: "No reaction starts this timer anywhere in the story.",
          beatId,
          attachmentId,
          path: `beats/${beatId}/body/attachments/${attachmentId}`,
        });
      }
    }

    return { errors, warnings };
  },
};