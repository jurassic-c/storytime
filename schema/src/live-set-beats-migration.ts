import type { MoveStep } from "./move-timer-bodies.js";
import {
  scanEnterFollowFamilyMigrationLeftovers,
  scanSharedWaitMigrationLeftovers,
  scanTimerFamilyMigrationLeftovers,
} from "./live-set-beats-migration-leftovers.js";
import {
  convertProvableWaitFollowDocument,
  documentHasProvableWaitFollowHosts,
} from "./live-set-beats-migration-convert-wait.js";
import type { StoryDocument } from "./story-document.js";

export const LIVE_SET_BEAT_KINDS = ["liveSet", "moveCharacter", "timer"] as const;

export const MIGRATION_NEEDS_AUTHOR_CODE = "MIGRATION_NEEDS_AUTHOR";

export type LiveSetBeatsMigrationStatus =
  | "complete"
  | "needs_author"
  | "legacy_pacing";

export type LiveSetBeatsMigrationSummary = {
  moveBeatsCreated: number;
  timerBeatsCreated: number;
  liveSetsCreated: number;
  reactionsMapped: number;
  skipped: number;
};

export type LiveSetBeatsMigrationLeftover = {
  code: string;
  message: string;
  beatId?: string;
  listenerId?: string;
};

export type LiveSetBeatsMigrationMeta = {
  convertedAt: string;
  status: LiveSetBeatsMigrationStatus;
  summary: LiveSetBeatsMigrationSummary;
  leftovers: LiveSetBeatsMigrationLeftover[];
};

export type AuthoringMeta = {
  liveSetBeatsMigration?: LiveSetBeatsMigrationMeta;
};

export function emptyLiveSetBeatsMigrationSummary(): LiveSetBeatsMigrationSummary {
  return {
    moveBeatsCreated: 0,
    timerBeatsCreated: 0,
    liveSetsCreated: 0,
    reactionsMapped: 0,
    skipped: 0,
  };
}

export function createCompleteLiveSetBeatsMigrationStamp(
  convertedAt: string,
): LiveSetBeatsMigrationMeta {
  return {
    convertedAt,
    status: "complete",
    summary: emptyLiveSetBeatsMigrationSummary(),
    leftovers: [],
  };
}

export function readAuthoringMeta(
  document: Pick<StoryDocument, "authoringMeta"> | Record<string, unknown>,
): AuthoringMeta | undefined {
  const meta = (document as { authoringMeta?: unknown }).authoringMeta;
  if (meta == null || typeof meta !== "object") {
    return undefined;
  }
  return meta as AuthoringMeta;
}

export function hasLegacyPlayPayload(document: StoryDocument): boolean {
  for (const beat of document.beats) {
    if ((beat.reactions?.length ?? 0) > 0) {
      return true;
    }
    if (beat.kind === "narration" && beat.body != null && typeof beat.body === "object") {
      const attachments = (beat.body as { attachments?: unknown }).attachments;
      if (Array.isArray(attachments) && attachments.length > 0) {
        return true;
      }
    }
  }
  return false;
}

export function readNarrationShowContinue(
  beat: StoryDocument["beats"][number],
): boolean {
  if (beat.kind !== "narration" || beat.body == null || typeof beat.body !== "object") {
    return false;
  }
  return (beat.body as { showContinue?: unknown }).showContinue === true;
}

export function hasLiveSetGraduationSignal(document: StoryDocument): boolean {
  for (const beat of document.beats) {
    if ((LIVE_SET_BEAT_KINDS as readonly string[]).includes(beat.kind)) {
      return true;
    }
    if (readNarrationShowContinue(beat)) {
      return true;
    }
  }
  return false;
}

export function withCompleteStamp<T extends Record<string, unknown>>(document: T): T {
  const existing = document.authoringMeta;
  if (
    existing != null &&
    typeof existing === "object" &&
    (existing as { liveSetBeatsMigration?: { status?: string } }).liveSetBeatsMigration
      ?.status === "complete"
  ) {
    return document;
  }
  return {
    ...document,
    authoringMeta: {
      ...(typeof existing === "object" && existing != null ? existing : {}),
      liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
        "2026-01-01T00:00:00.000Z",
      ),
    },
  };
}

export function isLiveSetConverted(document: StoryDocument): boolean {
  const migration = readAuthoringMeta(document)?.liveSetBeatsMigration;
  if (migration?.status === "needs_author") {
    return false;
  }
  if (hasLegacyPlayPayload(document)) {
    return false;
  }
  if (migration?.status === "complete") {
    return true;
  }
  return hasLiveSetGraduationSignal(document);
}

type ReactionAction = StoryDocument["beats"][number]["reactions"] extends
  | (infer R)[]
  | undefined
  ? R extends { do: infer D }
    ? D extends (infer A)[]
      ? A
      : never
    : never
  : never;

function scanConservativeMigrationBlockers(
  document: StoryDocument,
): LiveSetBeatsMigrationLeftover[] {
  const leftovers = scanTimerFamilyMigrationLeftovers(document);
  const skipBeatIds = new Set(
    leftovers
      .filter((item) => item.beatId != null)
      .map((item) => item.beatId as string),
  );

  for (const item of scanEnterFollowFamilyMigrationLeftovers(document, skipBeatIds)) {
    leftovers.push(item);
    if (item.beatId != null) {
      skipBeatIds.add(item.beatId);
    }
  }

  for (const item of scanSharedWaitMigrationLeftovers(document, skipBeatIds)) {
    leftovers.push(item);
  }

  return leftovers;
}

function isMoveReactionAction(action: ReactionAction): action is MoveStep {
  return (
    action.op === "enterSet" ||
    action.op === "leaveSet" ||
    action.op === "moveCharacterToLocation"
  );
}

const UNCONVERTIBLE_REACTION_MESSAGE =
  "This beat has a legacy reaction that cannot be converted automatically.";

type Beat = StoryDocument["beats"][number];

type ConvertResult =
  | { ok: true; document: StoryDocument; summary: LiveSetBeatsMigrationSummary }
  | { ok: false; leftovers: LiveSetBeatsMigrationLeftover[] };

function reactionHasWhenFilter(
  reaction: NonNullable<Beat["reactions"]>[number],
): boolean {
  return Object.values(reaction.when ?? {}).some((value) => value != null);
}

function stripLegacyBeatPayload(beat: Beat): Beat {
  const { reactions: _reactions, ...rest } = beat;
  if (rest.kind === "narration" && rest.body != null && typeof rest.body === "object") {
    const body = { ...(rest.body as Record<string, unknown>) };
    delete body.attachments;
    return { ...rest, body };
  }
  return rest;
}

function uniqueId(prefix: string, used: Set<string>, seq: { n: number }): string {
  let id = `${prefix}_${seq.n}`;
  while (used.has(id)) {
    seq.n += 1;
    id = `${prefix}_${seq.n}`;
  }
  used.add(id);
  seq.n += 1;
  return id;
}

/**
 * Lossless-only conversion: follow-free `beat.entered` / entry `scene.start` move
 * reactions become inserted Move beats ahead of the host (TRD §4 step 4), and
 * `revealContinue` becomes narration `showContinue`. Anything else is a leftover and
 * the whole story stays unchanged (`needs_author`).
 */
function convertConservativeFollowFree(document: StoryDocument): ConvertResult {
  const summary = emptyLiveSetBeatsMigrationSummary();
  const leftovers: LiveSetBeatsMigrationLeftover[] = [];
  const next = structuredClone(document) as StoryDocument;
  const usedBeatIds = new Set(next.beats.map((beat) => beat.id));
  const usedEdgeIds = new Set(next.edges.beat.map((edge) => edge.id));
  const moveSeq = { n: 0 };
  const edgeSeq = { n: 0 };
  const hostPlans: { host: Beat; steps: MoveStep[]; showContinue: boolean }[] = [];

  for (const host of next.beats) {
    const reactions = host.reactions ?? [];
    if (reactions.length === 0) {
      continue;
    }
    if ((LIVE_SET_BEAT_KINDS as readonly string[]).includes(host.kind)) {
      leftovers.push({
        code: MIGRATION_NEEDS_AUTHOR_CODE,
        message: UNCONVERTIBLE_REACTION_MESSAGE,
        beatId: host.id,
      });
      continue;
    }
    const isEntry =
      next.scenes.find((scene) => scene.id === host.sceneId)?.entryBeatId === host.id;
    const sceneStartSteps: MoveStep[] = [];
    const enteredSteps: MoveStep[] = [];
    let showContinue = false;
    let blocked = false;
    for (const reaction of reactions) {
      if (reaction.do.length === 0) {
        continue;
      }
      const eventOk =
        reaction.on === "beat.entered" || (reaction.on === "scene.start" && isEntry);
      const onlyMoveOrContinue = reaction.do.every(
        (action) => isMoveReactionAction(action) || action.op === "revealContinue",
      );
      const continueOk =
        host.kind === "narration" ||
        !reaction.do.some((action) => action.op === "revealContinue");
      if (!eventOk || reactionHasWhenFilter(reaction) || !onlyMoveOrContinue || !continueOk) {
        blocked = true;
        continue;
      }
      const target = reaction.on === "scene.start" ? sceneStartSteps : enteredSteps;
      for (const action of reaction.do) {
        if (isMoveReactionAction(action)) {
          target.push(action);
        } else {
          showContinue = true;
        }
      }
      summary.reactionsMapped += 1;
    }
    if (blocked) {
      leftovers.push({
        code: MIGRATION_NEEDS_AUTHOR_CODE,
        message: UNCONVERTIBLE_REACTION_MESSAGE,
        beatId: host.id,
      });
      continue;
    }
    hostPlans.push({
      host,
      steps: [...sceneStartSteps, ...enteredSteps],
      showContinue,
    });
  }

  if (leftovers.length > 0) {
    return { ok: false, leftovers };
  }

  for (const plan of hostPlans) {
    const { host } = plan;
    if (plan.showContinue) {
      const body: Record<string, unknown> =
        host.body != null && typeof host.body === "object"
          ? { ...(host.body as Record<string, unknown>) }
          : { text: "" };
      body.showContinue = true;
      host.body = body;
    }
    if (plan.steps.length === 0) {
      continue;
    }
    const moveId = uniqueId("beat_mv", usedBeatIds, moveSeq);
    const moveBeat: Beat = {
      id: moveId,
      sceneId: host.sceneId,
      kind: "moveCharacter",
      title: `Move: ${host.title ?? host.name ?? host.id}`,
      body: { steps: plan.steps },
      beatListeners: [],
    };
    for (const edge of next.edges.beat) {
      if (edge.toBeatId === host.id) {
        edge.toBeatId = moveId;
      }
    }
    for (const edge of next.edges.sceneBeat) {
      if (edge.toBeatId === host.id) {
        edge.toBeatId = moveId;
      }
    }
    for (const scene of next.scenes) {
      if (scene.entryBeatId === host.id) {
        scene.entryBeatId = moveId;
      }
    }
    if (next.entry.beatId === host.id) {
      next.entry.beatId = moveId;
    }
    next.edges.beat.push({
      id: uniqueId("edge_mv", usedEdgeIds, edgeSeq),
      fromBeatId: moveId,
      toBeatId: host.id,
    });
    next.beats.splice(next.beats.indexOf(host), 0, moveBeat);
    summary.moveBeatsCreated += 1;
  }

  next.beats = next.beats.map(stripLegacyBeatPayload);
  return { ok: true, document: next, summary };
}

function needsAuthorDocument(
  document: StoryDocument,
  leftovers: LiveSetBeatsMigrationLeftover[],
  convertedAt: string,
): StoryDocument {
  const existing = readAuthoringMeta(document)?.liveSetBeatsMigration;
  return {
    ...document,
    authoringMeta: {
      ...(document.authoringMeta ?? {}),
      liveSetBeatsMigration: {
        convertedAt:
          existing?.status === "needs_author" ? existing.convertedAt : convertedAt,
        status: "needs_author",
        summary: emptyLiveSetBeatsMigrationSummary(),
        leftovers,
      },
    },
  };
}

export function migrateLiveSetBeatsOnLoad(
  document: StoryDocument,
  convertedAt: string,
): StoryDocument {
  const existing = readAuthoringMeta(document)?.liveSetBeatsMigration;
  if (existing?.status === "complete" && !hasLegacyPlayPayload(document)) {
    return document;
  }

  const blockers = scanConservativeMigrationBlockers(document);
  if (blockers.length > 0) {
    return needsAuthorDocument(document, blockers, convertedAt);
  }

  if (!hasLegacyPlayPayload(document)) {
    if (!hasLiveSetGraduationSignal(document) && existing?.status !== "complete") {
      if (existing?.status === "legacy_pacing") {
        return document;
      }
      return {
        ...document,
        authoringMeta: {
          ...(document.authoringMeta ?? {}),
          liveSetBeatsMigration: {
            convertedAt,
            status: "legacy_pacing",
            summary: emptyLiveSetBeatsMigrationSummary(),
            leftovers: [],
          },
        },
      };
    }
    return {
      ...document,
      beats: document.beats.map(stripLegacyBeatPayload),
      authoringMeta: {
        ...(document.authoringMeta ?? {}),
        liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(convertedAt),
      },
    };
  }

  const result = documentHasProvableWaitFollowHosts(document)
    ? convertProvableWaitFollowDocument(document)
    : convertConservativeFollowFree(document);
  if (!result.ok) {
    return needsAuthorDocument(document, result.leftovers, convertedAt);
  }
  return {
    ...result.document,
    authoringMeta: {
      ...(result.document.authoringMeta ?? {}),
      liveSetBeatsMigration: {
        convertedAt,
        status: "complete",
        summary: result.summary,
        leftovers: [],
      },
    },
  };
}

/** True when a stored (pre-migration) document has not yet been persisted as converted. */
export function isLiveSetMigrationPendingPersist(stored: StoryDocument): boolean {
  const status = readAuthoringMeta(stored)?.liveSetBeatsMigration?.status;
  return status !== "complete" || hasLegacyPlayPayload(stored);
}

export function bumpStoryVersionMinor(version: string): string {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version.trim());
  if (!match) {
    return version;
  }
  return `${match[1]}.${Number(match[2]) + 1}.0`;
}

export function storyDocumentForExport(document: StoryDocument): Omit<StoryDocument, "authoringMeta"> {
  const { authoringMeta: _authoringMeta, ...exported } = document;
  return exported;
}

export function shouldBumpStoryVersionAfterMigration(
  before: StoryDocument,
  after: StoryDocument,
): boolean {
  const beforeMeta = readAuthoringMeta(before)?.liveSetBeatsMigration;
  const afterMeta = readAuthoringMeta(after)?.liveSetBeatsMigration;
  if (afterMeta?.status !== "complete") {
    return false;
  }
  if (hasLegacyPlayPayload(before) && !hasLegacyPlayPayload(after)) {
    return true;
  }
  return beforeMeta?.status !== "complete" && afterMeta.status === "complete";
}

export function reactionsRemainOnNonLiveSetBeats(document: StoryDocument): string[] {
  const migration = readAuthoringMeta(document)?.liveSetBeatsMigration;
  if (migration?.status !== "complete") {
    return [];
  }
  const beatIds: string[] = [];
  for (const beat of document.beats) {
    if (beat.kind === "liveSet") {
      continue;
    }
    if ((beat.reactions?.length ?? 0) > 0) {
      beatIds.push(beat.id);
    }
  }
  return beatIds;
}