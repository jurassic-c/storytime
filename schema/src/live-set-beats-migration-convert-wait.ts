import {
  isImmediateEnterFollowReaction,
  isWaitFollowHost,
  MIGRATION_IMMEDIATE_ENTER_FOLLOW_CODE,
  MIGRATION_TIMER_WAIT_GRAPH_CODE,
  scanTimerFamilyMigrationLeftovers,
} from "./live-set-beats-migration-leftovers.js";
import type {
  LiveSetBeatsMigrationLeftover,
  LiveSetBeatsMigrationSummary,
} from "./live-set-beats-migration.js";
import {
  emptyLiveSetBeatsMigrationSummary,
  MIGRATION_NEEDS_AUTHOR_CODE,
} from "./live-set-beats-migration.js";
import type { LiveSetListener } from "./live-set-listeners.js";
import type { MoveStep } from "./move-timer-bodies.js";
import type { StoryDocument } from "./story-document.js";

const LIVE_SET_BEAT_KINDS = ["liveSet", "moveCharacter", "timer"] as const;

type Beat = StoryDocument["beats"][number];
type ReactionAction = NonNullable<Beat["reactions"]>[number]["do"][number];

type ConvertResult =
  | { ok: true; document: StoryDocument; summary: LiveSetBeatsMigrationSummary }
  | { ok: false; leftovers: LiveSetBeatsMigrationLeftover[] };

function timerWaitSkipBeatIds(document: StoryDocument): Set<string> {
  return new Set(
    scanTimerFamilyMigrationLeftovers(document)
      .filter((item) => item.code === MIGRATION_TIMER_WAIT_GRAPH_CODE)
      .map((item) => item.beatId)
      .filter((id): id is string => id != null),
  );
}

export function documentHasProvableWaitFollowHosts(document: StoryDocument): boolean {
  const skip = timerWaitSkipBeatIds(document);
  return document.beats.some((beat) => isWaitFollowHost(document, beat, skip));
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

function stripLegacyBeatPayload(beat: Beat): Beat {
  const { reactions: _reactions, ...rest } = beat;
  if (rest.kind === "narration" && rest.body != null && typeof rest.body === "object") {
    const body = { ...(rest.body as Record<string, unknown>) };
    delete body.attachments;
    return { ...rest, body };
  }
  return rest;
}

function isMoveReactionAction(action: ReactionAction): action is MoveStep {
  return (
    action.op === "enterSet" ||
    action.op === "leaveSet" ||
    action.op === "moveCharacterToLocation"
  );
}

function reactionHasWhenFilter(reaction: NonNullable<Beat["reactions"]>[number]): boolean {
  return Object.values(reaction.when ?? {}).some((value) => value != null);
}

const UNCONVERTIBLE_REACTION_MESSAGE =
  "This beat has a legacy reaction that cannot be converted automatically.";

function reactionHasFollowEdge(reaction: NonNullable<Beat["reactions"]>[number]): boolean {
  return reaction.do.some((action) => action.op === "followEdge");
}

function listenerFromWaitReaction(input: {
  listenerId: string;
  reaction: NonNullable<Beat["reactions"]>[number];
  followEdgeId: string;
}): LiveSetListener {
  const eventNodeId = `${input.listenerId}_event`;
  const followNodeId = `${input.listenerId}_follow`;
  const when: NonNullable<LiveSetListener["when"]> = {};
  const reactionWhen = input.reaction.when ?? {};
  if (reactionWhen.characterId != null) {
    when.characterId = reactionWhen.characterId;
  }
  if (reactionWhen.setId != null) {
    when.setId = reactionWhen.setId;
  }
  if (reactionWhen.locationId != null) {
    when.locationId = reactionWhen.locationId;
  }

  return {
    id: input.listenerId,
    on: input.reaction.on,
    when,
    graph: {
      nodes: [
        { id: eventNodeId, type: "event" },
        { id: followNodeId, type: "followPath", edgeId: input.followEdgeId },
      ],
      edges: [{ id: `${input.listenerId}_edge`, source: eventNodeId, target: followNodeId }],
    },
  };
}

function remapFollowFreeSceneStart(document: StoryDocument): void {
  for (const beat of document.beats) {
    const isEntry =
      document.scenes.find((scene) => scene.id === beat.sceneId)?.entryBeatId === beat.id;
    if (!isEntry) {
      continue;
    }
    for (const reaction of beat.reactions ?? []) {
      if (
        reaction.on === "scene.start" &&
        !reactionHasFollowEdge(reaction) &&
        !reactionHasWhenFilter(reaction)
      ) {
        reaction.on = "beat.entered";
      }
    }
  }
}

function assertNoImmediateEnterFollowInWorkingCopy(
  document: StoryDocument,
): LiveSetBeatsMigrationLeftover | null {
  for (const beat of document.beats) {
    for (const reaction of beat.reactions ?? []) {
      if (isImmediateEnterFollowReaction(document, beat, reaction)) {
        return {
          code: MIGRATION_IMMEDIATE_ENTER_FOLLOW_CODE,
          message:
            "Legacy follow-on-enter on this beat must be rewritten before Play.",
          beatId: beat.id,
        };
      }
    }
  }
  return null;
}

function insertWaitLiveSets(
  document: StoryDocument,
  summary: LiveSetBeatsMigrationSummary,
  skipBeatIds: ReadonlySet<string>,
): LiveSetBeatsMigrationLeftover[] {
  const usedBeatIds = new Set(document.beats.map((beat) => beat.id));
  const usedEdgeIds = new Set(document.edges.beat.map((edge) => edge.id));
  const usedListenerIds = new Set<string>();
  const waitSeq = { n: 0 };
  const listenerSeq = { n: 0 };
  const leftovers: LiveSetBeatsMigrationLeftover[] = [];

  for (const host of [...document.beats]) {
    if (!isWaitFollowHost(document, host, skipBeatIds)) {
      continue;
    }

    const waitReactions = (host.reactions ?? []).filter(
      (reaction) =>
        reactionHasFollowEdge(reaction) &&
        !isImmediateEnterFollowReaction(document, host, reaction),
    );

    if (waitReactions.length === 0) {
      continue;
    }

    const followedEdgeIds = new Set<string>();
    for (const reaction of waitReactions) {
      for (const action of reaction.do) {
        if (action.op === "followEdge") {
          followedEdgeIds.add(action.edgeId);
        }
      }
    }

    if (host.kind === "liveSet") {
      const body =
        host.body != null && typeof host.body === "object"
          ? (host.body as { listeners?: LiveSetListener[] })
          : { listeners: [] };
      const listeners = [...(body.listeners ?? [])];
      for (const reaction of waitReactions) {
        for (const action of reaction.do) {
          if (action.op !== "followEdge") {
            continue;
          }
          const listenerId = uniqueId(`lst_wait_${host.id}`, usedListenerIds, listenerSeq);
          listeners.push(
            listenerFromWaitReaction({ listenerId, reaction, followEdgeId: action.edgeId }),
          );
          summary.reactionsMapped += 1;
        }
      }
      host.body = { ...body, listeners };
      host.reactions = (host.reactions ?? []).filter((reaction) => !waitReactions.includes(reaction));
      continue;
    }

    const waitBeatId = uniqueId("beat_wait", usedBeatIds, waitSeq);
    const waitTitle = `${host.title ?? host.name ?? host.id} wait`;
    const waitListeners: LiveSetListener[] = [];

    for (const reaction of waitReactions) {
      for (const action of reaction.do) {
        if (action.op !== "followEdge") {
          continue;
        }
        const listenerId = uniqueId(`lst_wait_${waitBeatId}`, usedListenerIds, listenerSeq);
        waitListeners.push(
          listenerFromWaitReaction({ listenerId, reaction, followEdgeId: action.edgeId }),
        );
        summary.reactionsMapped += 1;
      }
    }

    for (const edge of document.edges.beat) {
      if (edge.fromBeatId === host.id && followedEdgeIds.has(edge.id)) {
        edge.fromBeatId = waitBeatId;
      }
    }

    const bridgeId = uniqueId("edge_to_wait", usedEdgeIds, { n: 0 });
    document.edges.beat.push({
      id: bridgeId,
      fromBeatId: host.id,
      toBeatId: waitBeatId,
    });

    document.beats.push({
      id: waitBeatId,
      sceneId: host.sceneId,
      kind: "liveSet",
      title: waitTitle,
      name: waitTitle,
      body: { listeners: waitListeners },
      beatListeners: [],
    });

    host.reactions = (host.reactions ?? []).filter((reaction) => !waitReactions.includes(reaction));
    summary.liveSetsCreated += 1;
  }

  return leftovers;
}

function applyMoveAndShowContinuePlans(
  document: StoryDocument,
  summary: LiveSetBeatsMigrationSummary,
): LiveSetBeatsMigrationLeftover[] {
  const leftovers: LiveSetBeatsMigrationLeftover[] = [];
  const usedBeatIds = new Set(document.beats.map((beat) => beat.id));
  const usedEdgeIds = new Set(document.edges.beat.map((edge) => edge.id));
  const moveSeq = { n: 0 };
  const edgeSeq = { n: 0 };
  const hostPlans: { host: Beat; steps: MoveStep[]; showContinue: boolean }[] = [];

  for (const host of document.beats) {
    const reactions = host.reactions ?? [];
    if (reactions.length === 0) {
      continue;
    }
    if ((LIVE_SET_BEAT_KINDS as readonly string[]).includes(host.kind)) {
      if (reactions.length > 0) {
        leftovers.push({
          code: MIGRATION_NEEDS_AUTHOR_CODE,
          message: UNCONVERTIBLE_REACTION_MESSAGE,
          beatId: host.id,
        });
      }
      continue;
    }

    const isEntry =
      document.scenes.find((scene) => scene.id === host.sceneId)?.entryBeatId === host.id;
    const sceneStartSteps: MoveStep[] = [];
    const enteredSteps: MoveStep[] = [];
    let showContinue = false;
    let blocked = false;

    for (const reaction of reactions) {
      if (reaction.do.length === 0) {
        continue;
      }
      if (reactionHasFollowEdge(reaction)) {
        blocked = true;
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
    hostPlans.push({ host, steps: [...sceneStartSteps, ...enteredSteps], showContinue });
  }

  if (leftovers.length > 0) {
    return leftovers;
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
    for (const edge of document.edges.beat) {
      if (edge.toBeatId === host.id) {
        edge.toBeatId = moveId;
      }
    }
    for (const edge of document.edges.sceneBeat) {
      if (edge.toBeatId === host.id) {
        edge.toBeatId = moveId;
      }
    }
    for (const scene of document.scenes) {
      if (scene.entryBeatId === host.id) {
        scene.entryBeatId = moveId;
      }
    }
    if (document.entry.beatId === host.id) {
      document.entry.beatId = moveId;
    }
    document.edges.beat.push({
      id: uniqueId("edge_mv", usedEdgeIds, edgeSeq),
      fromBeatId: moveId,
      toBeatId: host.id,
    });
    document.beats.splice(document.beats.indexOf(host), 0, moveBeat);
    summary.moveBeatsCreated += 1;
  }

  return leftovers;
}

/**
 * TRD §4 steps 3–7: W_B wait Live Sets, move/showContinue extraction, strip legacy payloads.
 */
export function convertProvableWaitFollowDocument(document: StoryDocument): ConvertResult {
  const summary = emptyLiveSetBeatsMigrationSummary();
  const next = structuredClone(document) as StoryDocument;
  const skipBeatIds = timerWaitSkipBeatIds(next);

  remapFollowFreeSceneStart(next);

  const invariant = assertNoImmediateEnterFollowInWorkingCopy(next);
  if (invariant != null) {
    return { ok: false, leftovers: [invariant] };
  }

  insertWaitLiveSets(next, summary, skipBeatIds);

  const moveLeftovers = applyMoveAndShowContinuePlans(next, summary);
  if (moveLeftovers.length > 0) {
    return { ok: false, leftovers: moveLeftovers };
  }

  next.beats = next.beats.map(stripLegacyBeatPayload);
  return { ok: true, document: next, summary };
}