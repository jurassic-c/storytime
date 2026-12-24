import type { StoryDocument, StoryReaction, TimerAttachment } from "@storytime/schema";

import { PlaytestError, playtestStoppedMessage } from "./playtest-error.js";
import type { TimerScheduler } from "./timer-scheduler.js";

export type CharacterSetEventPayload = {
  character: string;
  set?: string;
  location?: string;
};

export type DispatchEventContext = {
  attachmentId?: string;
  timerBeatId?: string;
  beatId?: string;
  payload?: CharacterSetEventPayload;
};

export type ReactionRunnerContext = {
  document: StoryDocument;
  getCurrentBeatId: () => string;
  followBeatEdge: (edgeId: string) => void;
  dispatchEvent: (event: string, context?: DispatchEventContext | string) => void;
  timerScheduler: TimerScheduler;
  nowMs: () => number;
  onAwaitingContinue: (resume: () => void) => void;
  executeEnterSet: (characterId: string, setId: string) => void;
  executeLeaveSet: (characterId: string, setId: string) => void;
  executeMoveCharacterToLocation: (
    characterId: string,
    setId: string,
    locationId: string,
  ) => void;
};

function readTimerAttachments(beat: StoryDocument["beats"][number]): TimerAttachment[] {
  if (beat.kind !== "narration" || beat.body == null || typeof beat.body !== "object") {
    return [];
  }
  const attachments = (beat.body as { attachments?: unknown }).attachments;
  if (!Array.isArray(attachments)) {
    return [];
  }
  return attachments.filter(
    (item): item is TimerAttachment =>
      item != null &&
      typeof item === "object" &&
      (item as TimerAttachment).kind === "timer" &&
      typeof (item as TimerAttachment).id === "string",
  );
}

function reactionsForBeat(beat: StoryDocument["beats"][number]): StoryReaction[] {
  return beat.reactions ?? [];
}

function normalizeDispatchContext(
  context?: DispatchEventContext | string,
): DispatchEventContext | undefined {
  if (context === undefined) {
    return undefined;
  }
  if (typeof context === "string") {
    return { attachmentId: context };
  }
  return context;
}

export function matchesEvent(
  reaction: StoryReaction,
  event: string,
  context?: DispatchEventContext | string,
): boolean {
  if (reaction.on !== event) {
    return false;
  }

  const normalized = normalizeDispatchContext(context);
  const attachmentId = normalized?.attachmentId;
  const payload = normalized?.payload;

  if (event === "timer.completed" && reaction.when?.attachmentId != null) {
    return reaction.when.attachmentId === attachmentId;
  }

  if (reaction.when?.characterId != null) {
    if (payload?.character !== reaction.when.characterId) {
      return false;
    }
  }

  if (reaction.when?.setId != null) {
    if (payload?.set !== reaction.when.setId) {
      return false;
    }
  }

  if (reaction.when?.locationId != null) {
    if (payload?.location !== reaction.when.locationId) {
      return false;
    }
  }

  return true;
}

type StoryReactionAction = StoryReaction["do"][number];

function runDoActions(
  ctx: ReactionRunnerContext,
  beat: StoryDocument["beats"][number],
  actions: StoryReactionAction[],
  startIndex = 0,
): "ok" | "awaiting-continue" {
  for (let index = startIndex; index < actions.length; index += 1) {
    const action = actions[index]!;
    if (action.op === "startTimer") {
      const timers = readTimerAttachments(beat);
      const attachment = timers.find((item) => item.id === action.attachmentId);
      if (!attachment) {
        throw new PlaytestError(
          playtestStoppedMessage(
            "a reaction tries to start a timer that isn't on this beat.",
          ),
          "missing_timer_attachment",
        );
      }
      ctx.timerScheduler.start(attachment.id, attachment.durationMs, ctx.nowMs());
      continue;
    }

    if (action.op === "followEdge") {
      ctx.followBeatEdge(action.edgeId);
      continue;
    }

    if (action.op === "revealContinue") {
      const resumeIndex = index + 1;
      ctx.onAwaitingContinue(() => {
        const result = runDoActions(ctx, beat, actions, resumeIndex);
        if (result === "awaiting-continue") {
          return;
        }
      });
      return "awaiting-continue";
    }

    if (action.op === "enterSet") {
      ctx.executeEnterSet(action.characterId, action.setId);
      continue;
    }

    if (action.op === "leaveSet") {
      ctx.executeLeaveSet(action.characterId, action.setId);
      continue;
    }

    if (action.op === "moveCharacterToLocation") {
      ctx.executeMoveCharacterToLocation(
        action.characterId,
        action.setId,
        action.locationId,
      );
      continue;
    }
  }
  return "ok";
}

export function runReactionsForEvent(
  ctx: ReactionRunnerContext,
  event: string,
  context?: DispatchEventContext | string,
): void {
  const beat = ctx.document.beats.find((item) => item.id === ctx.getCurrentBeatId());
  if (!beat) {
    return;
  }

  const matching = reactionsForBeat(beat).filter((reaction) =>
    matchesEvent(reaction, event, context),
  );

  for (const reaction of matching) {
    const result = runDoActions(ctx, beat, reaction.do);
    if (result === "awaiting-continue") {
      return;
    }
  }
}