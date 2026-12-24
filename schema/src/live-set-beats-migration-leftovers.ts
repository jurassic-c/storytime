import type { StoryDocument } from "./story-document.js";
import type { StoryReaction } from "./story-document.js";
import type { LiveSetBeatsMigrationLeftover } from "./live-set-beats-migration.js";

export const MIGRATION_TIMER_WAIT_GRAPH_CODE = "MIGRATION_TIMER_WAIT_GRAPH";
export const MIGRATION_TIMER_ATTACHMENT_UNPROVEN_CODE =
  "MIGRATION_TIMER_ATTACHMENT_UNPROVEN";
export const MIGRATION_IMMEDIATE_ENTER_FOLLOW_CODE = "MIGRATION_IMMEDIATE_ENTER_FOLLOW";
export const MIGRATION_CONTINUE_WITH_WAIT_CODE = "MIGRATION_CONTINUE_WITH_WAIT";
export const MIGRATION_SHARED_WAIT_EVENT_CODE = "MIGRATION_SHARED_WAIT_EVENT";
export const MIGRATION_WAIT_EXTRA_EDGES_CODE = "MIGRATION_WAIT_EXTRA_EDGES";
export const MIGRATION_AMBIGUOUS_FOLLOW_CODE = "MIGRATION_AMBIGUOUS_FOLLOW";
export const MIGRATION_UNSCOPED_EVENT_CODE = "MIGRATION_UNSCOPED_EVENT";

const TIMER_WAIT_MESSAGE =
  "Legacy timer-wait pacing on this beat must be rewritten as a Timer beat before Play.";
const TIMER_ATTACHMENT_UNPROVEN_MESSAGE =
  "Legacy timer attachment on this beat must be replaced with a Timer beat before Play.";
const IMMEDIATE_ENTER_FOLLOW_MESSAGE =
  "Legacy follow-on-enter on this beat must be rewritten before Play.";
const CONTINUE_WITH_WAIT_MESSAGE =
  "Legacy Reveal Continue with a follow path on this beat must be rewritten before Play.";
const SHARED_WAIT_EVENT_MESSAGE =
  "Two or more wait reactions would listen for the same event — rewrite before Play.";
const WAIT_EXTRA_EDGES_MESSAGE =
  "Legacy follow path does not cover every outgoing edge from this beat.";
const AMBIGUOUS_FOLLOW_MESSAGE =
  "Ambiguous legacy follow paths on this beat must be rewritten before Play.";
const UNSCOPED_EVENT_MESSAGE =
  "Legacy beat-scoped reaction filters cannot be converted automatically on this beat.";

type Beat = StoryDocument["beats"][number];

function narrationTimerAttachmentIds(beat: Beat): Set<string> {
  const ids = new Set<string>();
  if (beat.kind !== "narration" || beat.body == null || typeof beat.body !== "object") {
    return ids;
  }
  const attachments = (beat.body as { attachments?: Array<{ id?: string; kind?: string }> })
    .attachments;
  if (!Array.isArray(attachments)) {
    return ids;
  }
  for (const attachment of attachments) {
    if (attachment?.kind === "timer" && attachment.id != null) {
      ids.add(attachment.id);
    }
  }
  return ids;
}

function beatTimerIdsInPlay(beat: Beat): Set<string> {
  const ids = narrationTimerAttachmentIds(beat);
  for (const reaction of beat.reactions ?? []) {
    for (const action of reaction.do) {
      if (action.op === "startTimer" && action.attachmentId != null) {
        ids.add(action.attachmentId);
      }
    }
  }
  return ids;
}

export function beatMatchesTimerWaitGraphPattern(beat: Beat): boolean {
  const timerIds = beatTimerIdsInPlay(beat);
  if (timerIds.size === 0) {
    return false;
  }
  for (const reaction of beat.reactions ?? []) {
    if (reaction.on !== "timer.completed") {
      continue;
    }
    const hasFollowEdge = reaction.do.some((action) => action.op === "followEdge");
    if (!hasFollowEdge) {
      continue;
    }
    const whenAttachmentId = reaction.when?.attachmentId;
    if (whenAttachmentId != null) {
      if (timerIds.has(whenAttachmentId)) {
        return true;
      }
      continue;
    }
    if (timerIds.size === 1) {
      return true;
    }
  }
  return false;
}

export function detectTimerWaitGraphLeftovers(
  document: StoryDocument,
): LiveSetBeatsMigrationLeftover[] {
  const leftovers: LiveSetBeatsMigrationLeftover[] = [];
  for (const beat of document.beats) {
    if (beatMatchesTimerWaitGraphPattern(beat)) {
      leftovers.push({
        code: MIGRATION_TIMER_WAIT_GRAPH_CODE,
        message: TIMER_WAIT_MESSAGE,
        beatId: beat.id,
      });
    }
  }
  return leftovers;
}

export function detectTimerAttachmentUnprovenLeftovers(
  document: StoryDocument,
  skipBeatIds: ReadonlySet<string>,
): LiveSetBeatsMigrationLeftover[] {
  const leftovers: LiveSetBeatsMigrationLeftover[] = [];
  for (const beat of document.beats) {
    if (skipBeatIds.has(beat.id)) {
      continue;
    }
    if (beat.kind !== "narration" || beat.body == null || typeof beat.body !== "object") {
      continue;
    }
    const attachments = (beat.body as { attachments?: unknown[] }).attachments;
    if (!Array.isArray(attachments) || attachments.length === 0) {
      continue;
    }
    leftovers.push({
      code: MIGRATION_TIMER_ATTACHMENT_UNPROVEN_CODE,
      message: TIMER_ATTACHMENT_UNPROVEN_MESSAGE,
      beatId: beat.id,
    });
  }
  return leftovers;
}

/** TRD §4 step 0 (b) then (e): timer-wait before attachment-only leftovers. */
export function scanTimerFamilyMigrationLeftovers(
  document: StoryDocument,
): LiveSetBeatsMigrationLeftover[] {
  const timerWait = detectTimerWaitGraphLeftovers(document);
  const timerWaitHosts = new Set(
    timerWait.map((item) => item.beatId).filter((id): id is string => id != null),
  );
  const attachmentUnproven = detectTimerAttachmentUnprovenLeftovers(document, timerWaitHosts);
  return [...timerWait, ...attachmentUnproven];
}

function isSceneEntryBeat(document: StoryDocument, beat: Beat): boolean {
  return (
    document.scenes.find((scene) => scene.id === beat.sceneId)?.entryBeatId === beat.id
  );
}

function reactionHasFollowEdge(reaction: StoryReaction): boolean {
  return reaction.do.some((action) => action.op === "followEdge");
}

function beatHasRevealContinueAndFollow(beat: Beat): boolean {
  let revealContinue = false;
  let followEdge = false;
  for (const reaction of beat.reactions ?? []) {
    for (const action of reaction.do) {
      if (action.op === "revealContinue") {
        revealContinue = true;
      }
      if (action.op === "followEdge") {
        followEdge = true;
      }
    }
  }
  return revealContinue && followEdge;
}

export function isImmediateEnterFollowReaction(
  document: StoryDocument,
  beat: Beat,
  reaction: StoryReaction,
): boolean {
  if (!reactionHasFollowEdge(reaction)) {
    return false;
  }
  if (beat.kind === "changeActiveSet") {
    return true;
  }
  if (reaction.on === "beat.entered") {
    return true;
  }
  if (reaction.on === "scene.start" && isSceneEntryBeat(document, beat)) {
    return true;
  }
  return false;
}

function reactionHasWhenFilter(reaction: StoryReaction): boolean {
  return Object.values(reaction.when ?? {}).some((value) => value != null);
}

function isBeatLifecycleEvent(on: string): boolean {
  return on === "beat.entered" || on === "beat.ended";
}

function waitFollowEventKey(reaction: StoryReaction): string {
  const when = reaction.when ?? {};
  const parts = (["attachmentId", "characterId", "setId", "locationId"] as const)
    .filter((key) => when[key] != null)
    .map((key) => `${key}=${when[key]}`);
  return `${reaction.on}|${parts.join("&")}`;
}

function pushUnique(
  leftovers: LiveSetBeatsMigrationLeftover[],
  item: LiveSetBeatsMigrationLeftover,
): void {
  if (
    leftovers.some(
      (existing) =>
        existing.code === item.code &&
        existing.beatId === item.beatId &&
        existing.listenerId === item.listenerId,
    )
  ) {
    return;
  }
  leftovers.push(item);
}

export function detectImmediateEnterFollowLeftovers(
  document: StoryDocument,
  skipBeatIds: ReadonlySet<string>,
): LiveSetBeatsMigrationLeftover[] {
  const leftovers: LiveSetBeatsMigrationLeftover[] = [];
  for (const beat of document.beats) {
    if (skipBeatIds.has(beat.id)) {
      continue;
    }
    let flagged = false;
    for (const reaction of beat.reactions ?? []) {
      if (isImmediateEnterFollowReaction(document, beat, reaction)) {
        flagged = true;
        break;
      }
    }
    if (flagged) {
      pushUnique(leftovers, {
        code: MIGRATION_IMMEDIATE_ENTER_FOLLOW_CODE,
        message: IMMEDIATE_ENTER_FOLLOW_MESSAGE,
        beatId: beat.id,
      });
    }
  }
  return leftovers;
}

export function detectContinueWithWaitLeftovers(
  document: StoryDocument,
  skipBeatIds: ReadonlySet<string>,
): LiveSetBeatsMigrationLeftover[] {
  const leftovers: LiveSetBeatsMigrationLeftover[] = [];
  for (const beat of document.beats) {
    if (skipBeatIds.has(beat.id)) {
      continue;
    }
    if (beatHasRevealContinueAndFollow(beat)) {
      pushUnique(leftovers, {
        code: MIGRATION_CONTINUE_WITH_WAIT_CODE,
        message: CONTINUE_WITH_WAIT_MESSAGE,
        beatId: beat.id,
      });
    }
  }
  return leftovers;
}

export function isWaitFollowHost(
  document: StoryDocument,
  beat: Beat,
  skipBeatIds: ReadonlySet<string>,
): boolean {
  if (skipBeatIds.has(beat.id) || beatMatchesTimerWaitGraphPattern(beat)) {
    return false;
  }
  for (const reaction of beat.reactions ?? []) {
    if (
      reactionHasFollowEdge(reaction) &&
      !isImmediateEnterFollowReaction(document, beat, reaction)
    ) {
      return true;
    }
  }
  return false;
}

export function detectWaitExtraEdgesLeftovers(
  document: StoryDocument,
  skipBeatIds: ReadonlySet<string>,
): LiveSetBeatsMigrationLeftover[] {
  const leftovers: LiveSetBeatsMigrationLeftover[] = [];
  for (const beat of document.beats) {
    if (!isWaitFollowHost(document, beat, skipBeatIds)) {
      continue;
    }
    const followedEdgeIds = new Set<string>();
    for (const reaction of beat.reactions ?? []) {
      if (isImmediateEnterFollowReaction(document, beat, reaction)) {
        continue;
      }
      for (const action of reaction.do) {
        if (action.op === "followEdge") {
          followedEdgeIds.add(action.edgeId);
        }
      }
    }
    const outgoing = document.edges.beat.filter((edge) => edge.fromBeatId === beat.id);
    const extra = outgoing.some((edge) => !followedEdgeIds.has(edge.id));
    if (extra) {
      pushUnique(leftovers, {
        code: MIGRATION_WAIT_EXTRA_EDGES_CODE,
        message: WAIT_EXTRA_EDGES_MESSAGE,
        beatId: beat.id,
      });
    }
  }
  return leftovers;
}

export function detectAmbiguousFollowLeftovers(
  document: StoryDocument,
  skipBeatIds: ReadonlySet<string>,
): LiveSetBeatsMigrationLeftover[] {
  const leftovers: LiveSetBeatsMigrationLeftover[] = [];
  const edgeToHosts = new Map<string, Set<string>>();

  for (const beat of document.beats) {
    if (skipBeatIds.has(beat.id)) {
      continue;
    }
    for (const reaction of beat.reactions ?? []) {
      if (!reactionHasFollowEdge(reaction) || reactionHasWhenFilter(reaction)) {
        continue;
      }
      for (const action of reaction.do) {
        if (action.op === "followEdge") {
          const hosts = edgeToHosts.get(action.edgeId) ?? new Set<string>();
          hosts.add(beat.id);
          edgeToHosts.set(action.edgeId, hosts);
        }
      }
    }
    const byEvent = new Map<string, number>();
    for (const reaction of beat.reactions ?? []) {
      if (!reactionHasFollowEdge(reaction) || reactionHasWhenFilter(reaction)) {
        continue;
      }
      const key = reaction.on;
      byEvent.set(key, (byEvent.get(key) ?? 0) + 1);
    }
    for (const count of byEvent.values()) {
      if (count > 1) {
        pushUnique(leftovers, {
          code: MIGRATION_AMBIGUOUS_FOLLOW_CODE,
          message: AMBIGUOUS_FOLLOW_MESSAGE,
          beatId: beat.id,
        });
      }
    }
  }

  for (const hosts of edgeToHosts.values()) {
    if (hosts.size < 2) {
      continue;
    }
    for (const beatId of hosts) {
      pushUnique(leftovers, {
        code: MIGRATION_AMBIGUOUS_FOLLOW_CODE,
        message: AMBIGUOUS_FOLLOW_MESSAGE,
        beatId,
      });
    }
  }
  return leftovers;
}

export function detectUnscopedEventLeftovers(
  document: StoryDocument,
  skipBeatIds: ReadonlySet<string>,
): LiveSetBeatsMigrationLeftover[] {
  const leftovers: LiveSetBeatsMigrationLeftover[] = [];
  for (const beat of document.beats) {
    if (skipBeatIds.has(beat.id)) {
      continue;
    }
    for (const reaction of beat.reactions ?? []) {
      if (!isBeatLifecycleEvent(reaction.on) || !reactionHasWhenFilter(reaction)) {
        continue;
      }
      if (reactionHasFollowEdge(reaction)) {
        continue;
      }
      pushUnique(leftovers, {
        code: MIGRATION_UNSCOPED_EVENT_CODE,
        message: UNSCOPED_EVENT_MESSAGE,
        beatId: beat.id,
      });
      break;
    }
  }
  return leftovers;
}

export function detectSharedWaitEventLeftovers(
  document: StoryDocument,
  skipBeatIds: ReadonlySet<string>,
): LiveSetBeatsMigrationLeftover[] {
  const eventToHosts = new Map<string, Set<string>>();
  for (const beat of document.beats) {
    if (!isWaitFollowHost(document, beat, skipBeatIds)) {
      continue;
    }
    for (const reaction of beat.reactions ?? []) {
      if (
        !reactionHasFollowEdge(reaction) ||
        isImmediateEnterFollowReaction(document, beat, reaction)
      ) {
        continue;
      }
      const key = waitFollowEventKey(reaction);
      const hosts = eventToHosts.get(key) ?? new Set<string>();
      hosts.add(beat.id);
      eventToHosts.set(key, hosts);
    }
  }
  for (const hosts of eventToHosts.values()) {
    if (hosts.size >= 2) {
      return [
        {
          code: MIGRATION_SHARED_WAIT_EVENT_CODE,
          message: SHARED_WAIT_EVENT_MESSAGE,
        },
      ];
    }
  }
  return [];
}

/** TRD §4 step 0 (c) and (d): enter-follow and wait-shape leftovers. */
export function scanEnterFollowFamilyMigrationLeftovers(
  document: StoryDocument,
  skipBeatIds: ReadonlySet<string>,
): LiveSetBeatsMigrationLeftover[] {
  const leftovers: LiveSetBeatsMigrationLeftover[] = [];
  for (const item of detectImmediateEnterFollowLeftovers(document, skipBeatIds)) {
    pushUnique(leftovers, item);
  }
  for (const item of detectContinueWithWaitLeftovers(document, skipBeatIds)) {
    pushUnique(leftovers, item);
  }
  for (const item of detectWaitExtraEdgesLeftovers(document, skipBeatIds)) {
    pushUnique(leftovers, item);
  }
  for (const item of detectAmbiguousFollowLeftovers(document, skipBeatIds)) {
    pushUnique(leftovers, item);
  }
  for (const item of detectUnscopedEventLeftovers(document, skipBeatIds)) {
    pushUnique(leftovers, item);
  }
  return leftovers;
}

/** TRD §4 step 0 (f): shared wait Live Set pre-flight. */
export function scanSharedWaitMigrationLeftovers(
  document: StoryDocument,
  skipBeatIds: ReadonlySet<string>,
): LiveSetBeatsMigrationLeftover[] {
  return detectSharedWaitEventLeftovers(document, skipBeatIds);
}