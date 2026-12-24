import { z } from "zod";


export const dialogLineNodeSchema = z.object({
  kind: z.literal("line"),
  id: z.string(),
  speakerId: z.string().nullable().optional(),
  text: z.string(),
});

export const dialogPlayerChoiceNodeSchema = z.object({
  kind: z.literal("playerChoice"),
  id: z.string(),
  speakerId: z.string().nullable().optional(),
  promptText: z.string().optional(),
});

export const dialogBeatBodySchema = z.object({
  nodes: z.array(z.union([dialogLineNodeSchema, dialogPlayerChoiceNodeSchema])),
});

export type DialogLineNode = z.infer<typeof dialogLineNodeSchema>;
export type DialogPlayerChoiceNode = z.infer<typeof dialogPlayerChoiceNodeSchema>;
export type DialogBeatBody = z.infer<typeof dialogBeatBodySchema>;

/** Minimal beat shape so both persisted `StoryDocument` and editor graph beats qualify. */
export type DialogBeatLike = { kind: string; body?: unknown };

export type DialogPathDocumentLike = {
  beats: ReadonlyArray<DialogBeatLike & { id: string }>;
};

export function parseDialogBeatBody(beat: DialogBeatLike): DialogBeatBody | null {
  if (beat.kind !== "dialog") {
    return null;
  }
  const parsed = dialogBeatBodySchema.safeParse(beat.body);
  return parsed.success ? parsed.data : null;
}

export function dialogEndingMode(body: DialogBeatBody): "linesOnly" | "playerChoice" {
  const last = body.nodes[body.nodes.length - 1];
  return last?.kind === "playerChoice" ? "playerChoice" : "linesOnly";
}

export function dialogBeatHasTerminalPlayerChoice(beat: DialogBeatLike): boolean {
  const body = parseDialogBeatBody(beat);
  if (!body) {
    return false;
  }
  return dialogEndingMode(body) === "playerChoice";
}

export function countDialogLines(body: DialogBeatBody): number {
  return body.nodes.filter((node) => node.kind === "line").length;
}

export function findDialogPlayerChoiceNode(
  body: DialogBeatBody,
): DialogPlayerChoiceNode | undefined {
  return body.nodes.find((node): node is DialogPlayerChoiceNode => node.kind === "playerChoice");
}

export function isPlayerOptionPath(
  document: DialogPathDocumentLike,
  path: { fromBeatId: string },
): boolean {
  const fromBeat = document.beats.find((beat) => beat.id === path.fromBeatId);
  if (!fromBeat) {
    return false;
  }
  if (fromBeat.kind === "choice") {
    return true;
  }
  if (fromBeat.kind === "dialog") {
    const body = parseDialogBeatBody(fromBeat);
    if (body && dialogEndingMode(body) === "playerChoice") {
      return true;
    }
  }
  return false;
}