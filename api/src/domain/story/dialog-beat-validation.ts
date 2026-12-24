import {
  dialogEndingMode,
  dialogBeatBodySchema,
  isLiveSetConverted,
  parseDialogBeatBody,
  type StoryDocument,
} from "@storytime/schema";

import type { ValidationIssue } from "./story-validation-service.js";

export function validateDialogBeats(document: StoryDocument): {
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
} {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  const converted = isLiveSetConverted(document);

  for (const beat of document.beats) {
    if (beat.kind !== "dialog") {
      continue;
    }

    if (!converted) {
      errors.push({
        code: "DIALOG_REQUIRES_CONVERTED_STORY",
        message:
          "Dialog beats require a converted Live Set story. Convert the story or remove Dialog beats.",
        beatId: beat.id,
        path: `beats/${beat.id}`,
      });
    }

    const parsed = dialogBeatBodySchema.safeParse(beat.body);
    if (!parsed.success) {
      errors.push({
        code: "DIALOG_BODY_INVALID",
        message: "Dialog beat body is invalid.",
        beatId: beat.id,
        path: `beats/${beat.id}/body`,
      });
      continue;
    }

    const body = parsed.data;
    const seenIds = new Set<string>();
    for (const node of body.nodes) {
      if (seenIds.has(node.id)) {
        errors.push({
          code: "DUPLICATE_DIALOG_NODE_ID",
          message: `Duplicate dialog node id "${node.id}".`,
          beatId: beat.id,
          path: `beats/${beat.id}/body/nodes/${node.id}`,
        });
      }
      seenIds.add(node.id);

      if (node.kind === "line") {
        if (!node.text.trim().length) {
          errors.push({
            code: "EMPTY_DIALOG_LINE_TEXT",
            message: "Dialog line text cannot be empty.",
            beatId: beat.id,
            path: `beats/${beat.id}/body/nodes/${node.id}/text`,
          });
        }
      }
    }

    if (body.nodes.length === 0) {
      warnings.push({
        code: "EMPTY_DIALOG_BEAT",
        message: "No conversation yet. Add dialog lines before playtesting.",
        beatId: beat.id,
        path: `beats/${beat.id}/body`,
      });
    }

    const endingMode = dialogEndingMode(body);
    for (const path of document.edges.beat) {
      if (path.fromBeatId !== beat.id) {
        continue;
      }
      const pathKind = path.kind ?? "default";
      if (endingMode === "linesOnly" && pathKind === "choice") {
        errors.push({
          code: "DIALOG_PATH_KIND_MISMATCH",
          message:
            "Lines-only Dialog beats use plain Continue paths (not choice option paths).",
          beatId: beat.id,
          edgeId: path.id,
          path: `edges/beat/${path.id}`,
        });
      }
      if (endingMode === "playerChoice" && pathKind !== "choice") {
        errors.push({
          code: "DIALOG_PATH_KIND_MISMATCH",
          message: "Dialog player-choice beats require choice option paths.",
          beatId: beat.id,
          edgeId: path.id,
          path: `edges/beat/${path.id}`,
        });
      }
    }
  }

  return { errors, warnings };
}

export function dialogEndingModeForBeat(
  beat: StoryDocument["beats"][number],
): "linesOnly" | "playerChoice" | null {
  const body = parseDialogBeatBody(beat);
  if (!body) {
    return null;
  }
  return dialogEndingMode(body);
}