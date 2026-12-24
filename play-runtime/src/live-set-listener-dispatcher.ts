import {
  matchesLiveSetListenerEvent,
  readListenerApplyEffects,
  readLiveSetBody,
  readListenerFollowPathEdgeId,
  readBeatListeners,
  readListenerStateCondition,
  readSceneRules,
  type LiveSetListener,
  type LiveSetListenerMatchContext,
  type StoryDocument,
} from "@storytime/schema";

import { applyEffects } from "./effect-applier.js";
import { evaluateListenerStateCondition } from "./listener-state-condition.js";
import type { BeatActiveWindow, LiveSetFollowPathSlot } from "./live-set-dispatch-queue.js";
import { PLAYTEST_LIVE_SET_MULTI_FOLLOW_CONFLICT_MESSAGE, PlaytestError } from "./playtest-error.js";
import type { LiveState } from "./live-state-bootstrap.js";
import type { DispatchEventContext } from "./reaction-runner.js";

export type LiveSetDispatchTurnContext = {
  document: StoryDocument;
  armedLiveSetBeatIds: ReadonlySet<string>;
  currentBeatId: string;
  followPathSlot: LiveSetFollowPathSlot;
  beatActiveWindow: BeatActiveWindow;
  liveState: LiveState;
};

type SnapshotMatchedLiveSetListener = {
  liveSetBeatId: string;
  listener: LiveSetListener;
};

export type SnapshotMatches = {
  beatLocal: LiveSetListener[];
  sceneRules: LiveSetListener[];
  liveSet: SnapshotMatchedLiveSetListener[];
};

function normalizeMatchContext(
  context?: DispatchEventContext | string,
): LiveSetListenerMatchContext | undefined {
  if (context === undefined) {
    return undefined;
  }
  if (typeof context === "string") {
    return { attachmentId: context };
  }
  return {
    attachmentId: context.attachmentId,
    timerBeatId: context.timerBeatId,
    beatId: context.beatId,
    payload: context.payload,
  };
}

function liveSetBeatIdsInDispatchOrder(
  document: StoryDocument,
  armedLiveSetBeatIds: ReadonlySet<string>,
  sceneId: string,
): string[] {
  return document.beats
    .filter(
      (beat) =>
        beat.sceneId === sceneId &&
        beat.kind === "liveSet" &&
        armedLiveSetBeatIds.has(beat.id),
    )
    .map((beat) => beat.id);
}

function sceneIdForBeat(document: StoryDocument, beatId: string): string | null {
  const beat = document.beats.find((item) => item.id === beatId);
  return beat?.sceneId ?? null;
}

function listenerMatchesSnapshot(
  listener: LiveSetListener,
  event: string,
  matchContext: LiveSetListenerMatchContext | undefined,
  liveState: LiveState,
): boolean {
  if (!matchesLiveSetListenerEvent(listener, event, matchContext)) {
    return false;
  }
  const stateCondition = readListenerStateCondition(listener);
  if (stateCondition && !evaluateListenerStateCondition(stateCondition, liveState)) {
    return false;
  }
  return true;
}

function collectBeatLocalMatches(
  document: StoryDocument,
  activeBeatWindowId: string | null,
  event: string,
  matchContext: LiveSetListenerMatchContext | undefined,
  liveState: LiveState,
): LiveSetListener[] {
  const beatLocal: LiveSetListener[] = [];
  if (event === "scene.start") {
    return beatLocal;
  }
  if (!activeBeatWindowId) {
    return beatLocal;
  }
  const beat = document.beats.find((item) => item.id === activeBeatWindowId);
  if (!beat) {
    return beatLocal;
  }
  for (const listener of readBeatListeners(beat)) {
    if (listenerMatchesSnapshot(listener, event, matchContext, liveState)) {
      beatLocal.push(listener);
    }
  }
  return beatLocal;
}

/**
 * One pre-effect snapshot across beat listeners, scene rules, and Live Set listeners (D1).
 */
export function collectSnapshotMatches(
  document: StoryDocument,
  armedLiveSetBeatIds: ReadonlySet<string>,
  sceneId: string,
  event: string,
  matchContext: LiveSetListenerMatchContext | undefined,
  liveState: LiveState,
  activeBeatWindowId: string | null,
): SnapshotMatches {
  const beatLocalScopeBeatId =
    event === "beat.ended" && matchContext?.beatId
      ? matchContext.beatId
      : activeBeatWindowId;
  const beatLocal = collectBeatLocalMatches(
    document,
    beatLocalScopeBeatId,
    event,
    matchContext,
    liveState,
  );

  const sceneRules: LiveSetListener[] = [];
  const scene = document.scenes.find((item) => item.id === sceneId);
  if (scene) {
    for (const listener of readSceneRules(scene)) {
      if (listenerMatchesSnapshot(listener, event, matchContext, liveState)) {
        sceneRules.push(listener);
      }
    }
  }

  const liveSet: SnapshotMatchedLiveSetListener[] = [];
  for (const liveSetBeatId of liveSetBeatIdsInDispatchOrder(
    document,
    armedLiveSetBeatIds,
    sceneId,
  )) {
    const beat = document.beats.find((item) => item.id === liveSetBeatId);
    if (!beat || beat.kind !== "liveSet") {
      continue;
    }
    const { listeners } = readLiveSetBody(beat);
    for (const listener of listeners) {
      if (listenerMatchesSnapshot(listener, event, matchContext, liveState)) {
        liveSet.push({ liveSetBeatId, listener });
      }
    }
  }

  return { beatLocal, sceneRules, liveSet };
}

function liveSetEventDisplayLabel(event: string): string {
  switch (event) {
    case "beat.entered":
      return "Beat enters";
    case "beat.ended":
      return "Beat ends";
    case "timer.completed":
      return "Timer finished";
    case "characterEnteredSet":
      return "Character enters set";
    case "characterLeftSet":
      return "Character leaves set";
    case "characterEnteredSetLocation":
      return "Character enters location";
    default:
      return event;
  }
}

function liveSetBeatDisplayTitle(beat: StoryDocument["beats"][number]): string {
  return beat.title?.trim() || beat.name?.trim() || beat.id;
}

function assertNoLiveSetMultiFollowConflict(
  document: StoryDocument,
  matched: SnapshotMatchedLiveSetListener[],
  event: string,
): void {
  const wouldFollowBeatIds = [
    ...new Set(
      matched
        .filter(({ listener }) => readListenerFollowPathEdgeId(listener) != null)
        .map(({ liveSetBeatId }) => liveSetBeatId),
    ),
  ];
  if (wouldFollowBeatIds.length < 2) {
    return;
  }
  const titles = wouldFollowBeatIds.map((beatId) => {
    const beat = document.beats.find((item) => item.id === beatId);
    return beat ? liveSetBeatDisplayTitle(beat) : beatId;
  });
  throw new PlaytestError(
    PLAYTEST_LIVE_SET_MULTI_FOLLOW_CONFLICT_MESSAGE(liveSetEventDisplayLabel(event), titles),
    "live_set_multi_follow_conflict",
  );
}

/**
 * Dispatches one scene hearable event: beat listeners, scene rules, then Live Set follow paths (D1).
 */
export function dispatchLiveSetSceneEvent(
  ctx: LiveSetDispatchTurnContext,
  event: string,
  context?: DispatchEventContext | string,
): void {
  const matchContext = normalizeMatchContext(context);
  ctx.beatActiveWindow.beforeDispatch(event, matchContext);
  const sceneId = sceneIdForBeat(ctx.document, ctx.currentBeatId);
  if (!sceneId) {
    ctx.beatActiveWindow.afterDispatch(event, matchContext);
    return;
  }

  const snapshotMatches = collectSnapshotMatches(
    ctx.document,
    ctx.armedLiveSetBeatIds,
    sceneId,
    event,
    matchContext,
    ctx.liveState,
    ctx.beatActiveWindow.activeBeatId,
  );

  assertNoLiveSetMultiFollowConflict(ctx.document, snapshotMatches.liveSet, event);

  for (const listener of snapshotMatches.beatLocal) {
    applyEffects(readListenerApplyEffects(listener), ctx.liveState);
  }
  for (const listener of snapshotMatches.sceneRules) {
    applyEffects(readListenerApplyEffects(listener), ctx.liveState);
  }

  for (const { liveSetBeatId, listener } of snapshotMatches.liveSet) {
    const edgeId = readListenerFollowPathEdgeId(listener);
    if (!edgeId) {
      continue;
    }
    if (ctx.currentBeatId !== liveSetBeatId) {
      continue;
    }
    ctx.followPathSlot.setFollowPath(edgeId);
  }

  ctx.beatActiveWindow.afterDispatch(event, matchContext);
}