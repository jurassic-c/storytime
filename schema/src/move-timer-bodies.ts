import { z } from "zod";

import {
  enterSetActionSchema,
  leaveSetActionSchema,
  moveCharacterToLocationActionSchema,
} from "./story-document.js";

export const moveStepSchema = z.discriminatedUnion("op", [
  enterSetActionSchema,
  leaveSetActionSchema,
  moveCharacterToLocationActionSchema,
]);

export type MoveStep = z.infer<typeof moveStepSchema>;

export const moveCharacterBodySchema = z.object({
  steps: z.array(moveStepSchema).default([]),
});

export type MoveCharacterBody = z.infer<typeof moveCharacterBodySchema>;

export const timerBeatBodySchema = z.object({
  durationMs: z.number().int().nonnegative(),
});

export type TimerBeatBody = z.infer<typeof timerBeatBodySchema>;

export function readMoveCharacterBody(beat: {
  kind: string;
  body?: unknown;
}): MoveCharacterBody {
  if (beat.kind !== "moveCharacter") {
    return { steps: [] };
  }
  if (beat.body == null || typeof beat.body !== "object") {
    return { steps: [] };
  }
  const parsed = moveCharacterBodySchema.safeParse(beat.body);
  return parsed.success ? parsed.data : { steps: [] };
}

export function isMoveStepComplete(step: MoveStep): boolean {
  if (!step.characterId.trim() || !step.setId.trim()) {
    return false;
  }
  if (step.op === "moveCharacterToLocation" && !step.locationId.trim()) {
    return false;
  }
  return true;
}

export function isMoveCharacterBodyPlayReady(steps: MoveStep[]): boolean {
  return steps.length > 0 && steps.every(isMoveStepComplete);
}

export function readTimerBeatBody(beat: {
  kind: string;
  body?: unknown;
}): TimerBeatBody | null {
  if (beat.kind !== "timer") {
    return null;
  }
  const parsed = timerBeatBodySchema.safeParse(beat.body);
  return parsed.success ? parsed.data : null;
}

export function isTimerBeatBodyPlayReady(beat: {
  kind: string;
  body?: unknown;
}): boolean {
  return readTimerBeatBody(beat) != null;
}