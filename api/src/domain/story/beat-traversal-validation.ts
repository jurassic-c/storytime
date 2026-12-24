import {
  dialogEndingMode,
  isLiveSetConverted,
  parseDialogBeatBody,
  readListenerFollowPathEdgeId,
  readLiveSetBody,
  type GateExpression,
  type StoryDocument,
} from "@storytime/schema";

import { dialogEndingModeForBeat } from "./dialog-beat-validation.js";
import type { ValidationIssue } from "./story-validation-service.js";

const BR24_FINISH_BEAT_KINDS = new Set<StoryDocument["beats"][number]["kind"]>([
  "narration",
  "changeActiveSet",
  "moveCharacter",
  "timer",
]);

function beatById(
  document: StoryDocument,
  beatId: string,
): StoryDocument["beats"][number] | undefined {
  return document.beats.find((beat) => beat.id === beatId);
}

function listBr24OutgoingBeatEdges(
  document: StoryDocument,
  fromBeatId: string,
  sceneId: string,
): StoryDocument["edges"]["beat"] {
  const fromBeat = beatById(document, fromBeatId);
  if (!fromBeat || fromBeat.kind === "choice") {
    return [];
  }
  let dialogLinesOnly = false;
  if (fromBeat.kind === "dialog") {
    const body = parseDialogBeatBody(fromBeat);
    if (!body || dialogEndingMode(body) === "playerChoice") {
      return [];
    }
    dialogLinesOnly = true;
  }
  return document.edges.beat.filter((edge) => {
    if (edge.fromBeatId !== fromBeatId) {
      return false;
    }
    if (!dialogLinesOnly && edge.kind === "choice") {
      return false;
    }
    if (!edge.toBeatId || edge.toBeatId === "") {
      return false;
    }
    const target = beatById(document, edge.toBeatId);
    return target?.sceneId === sceneId;
  });
}

function outgoingBeatEdgesFromBeat(
  document: StoryDocument,
  fromBeatId: string,
): StoryDocument["edges"]["beat"] {
  return document.edges.beat.filter(
    (edge) => edge.fromBeatId === fromBeatId && edge.toBeatId && edge.toBeatId !== "",
  );
}

function isUngatedNonElseEdge(edge: StoryDocument["edges"]["beat"][number]): boolean {
  return edge.isElse !== true && (edge.gates ?? []).length === 0;
}

function stableJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableJson(item)).join(",")}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableJson(record[key])}`).join(",")}}`;
}

function gateSetFingerprint(gates: GateExpression[] | undefined): string {
  const list = [...(gates ?? [])].map((gate) => stableJson(gate));
  list.sort();
  return list.join("|");
}

function collectPositiveEqKeys(
  gates: GateExpression[] | undefined,
): Array<{ source: string; key: string; value: string }> {
  const found: Array<{ source: string; key: string; value: string }> = [];
  const walk = (expr: GateExpression) => {
    if (expr.op === "eq" && expr.source && expr.key) {
      found.push({
        source: expr.source,
        key: expr.key,
        value: stableJson(expr.value),
      });
      return;
    }
    if (expr.op === "and" && expr.gates) {
      for (const gate of expr.gates) {
        walk(gate);
      }
    }
  };
  for (const gate of gates ?? []) {
    walk(gate);
  }
  return found;
}

export function validateGatedPathOverlap(
  nonElseEdges: StoryDocument["edges"]["beat"],
  beatId: string,
): ValidationIssue[] {
  const warnings: ValidationIssue[] = [];
  const ungated = nonElseEdges.filter(isUngatedNonElseEdge);
  if (ungated.length >= 2) {
    warnings.push({
      code: "AMBIGUOUS_BEAT_TRAVERSAL",
      message:
        "More than one outgoing path has no gates. Play will stop with AMBIGUOUS_BEAT_TRAVERSAL if more than one path passes.",
      beatId,
      path: `beats/${beatId}`,
      edgeId: ungated[0]?.id,
    });
  }

  for (let i = 0; i < nonElseEdges.length; i += 1) {
    for (let j = i + 1; j < nonElseEdges.length; j += 1) {
      const a = nonElseEdges[i]!;
      const b = nonElseEdges[j]!;
      const fingerprintA = gateSetFingerprint(a.gates);
      const fingerprintB = gateSetFingerprint(b.gates);
      if (fingerprintA !== "" && fingerprintA === fingerprintB) {
        warnings.push({
          code: "AMBIGUOUS_GATE_OVERLAP",
          message:
            "Two outgoing paths have identical gate sets. Play may stop at runtime if more than one path passes. Edit connection on the highlighted path to change gates or add Else.",
          beatId,
          path: `beats/${beatId}`,
          edgeId: a.id,
        });
        continue;
      }
      const eqA = collectPositiveEqKeys(a.gates);
      const eqB = collectPositiveEqKeys(b.gates);
      let overlapReported = false;
      for (const keyA of eqA) {
        if (overlapReported) {
          break;
        }
        for (const keyB of eqB) {
          if (
            keyA.source === keyB.source &&
            keyA.key === keyB.key &&
            keyA.value === keyB.value
          ) {
            warnings.push({
              code: "AMBIGUOUS_GATE_OVERLAP",
              message:
                "Two outgoing paths both require the same equals gate. Play may stop at runtime if more than one path passes. Edit connection on the highlighted path to adjust gates.",
              beatId,
              path: `beats/${beatId}`,
              edgeId: a.id,
            });
            overlapReported = true;
            break;
          }
        }
      }
    }
  }
  return warnings;
}

export function validateEdgeElseAndGates(document: StoryDocument): {
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
} {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];

  const elseEdgeIds = new Set(
    document.edges.beat.filter((edge) => edge.isElse === true).map((edge) => edge.id),
  );

  for (const edge of document.edges.beat) {
    if (edge.isElse !== true) {
      continue;
    }
    const fromBeat = beatById(document, edge.fromBeatId);
    if ((edge.gates ?? []).length > 0) {
      errors.push({
        code: "GATED_ELSE_EDGE",
        message: "An Else / fallback path cannot have gates.",
        beatId: edge.fromBeatId,
        path: `edges/beat/${edge.id}`,
        edgeId: edge.id,
      });
    }
    if (edge.kind === "choice" || fromBeat?.kind === "choice") {
      errors.push({
        code: "ELSE_ON_CHOICE_PATH",
        message: "Choice options are picked by the player — Else isn't used here. Gate each option instead.",
        beatId: edge.fromBeatId,
        path: `edges/beat/${edge.id}`,
        edgeId: edge.id,
      });
    }
    if (fromBeat?.kind === "liveSet") {
      errors.push({
        code: "ELSE_ON_LIVE_SET_PATH",
        message: "Else isn't used on Live Set exit paths.",
        beatId: edge.fromBeatId,
        path: `edges/beat/${edge.id}`,
        edgeId: edge.id,
      });
    }
  }

  for (const beat of document.beats) {
    const outgoing = outgoingBeatEdgesFromBeat(document, beat.id);
    const elseEdges = outgoing.filter((edge) => edge.isElse === true);
    if (elseEdges.length > 1) {
      errors.push({
        code: "MULTIPLE_ELSE_EDGES",
        message: "At most one Else / fallback path is allowed from a beat.",
        beatId: beat.id,
        path: `beats/${beat.id}`,
      });
    }
    if (outgoing.length === 1 && outgoing[0]?.isElse === true) {
      warnings.push({
        code: "ELSE_ONLY_OUTGOING",
        message:
          "The only outgoing path from this beat is Else / fallback. Add at least one gated path or the beat may be unreachable until no gates pass.",
        beatId: beat.id,
        path: `beats/${beat.id}`,
        edgeId: outgoing[0]?.id,
      });
    }
  }

  for (const beat of document.beats) {
    if (beat.kind !== "liveSet") {
      continue;
    }
    for (const listener of readLiveSetBody(beat).listeners) {
      const followEdgeId = readListenerFollowPathEdgeId(listener);
      if (followEdgeId && elseEdgeIds.has(followEdgeId)) {
        errors.push({
          code: "FOLLOW_PATH_TARGETS_ELSE_EDGE",
          message: "A Live Set follow path cannot target an Else / fallback edge.",
          beatId: beat.id,
          path: `beats/${beat.id}`,
          edgeId: followEdgeId,
        });
      }
    }
  }

  return { errors, warnings };
}

export function validateAmbiguousBeatTraversal(document: StoryDocument): {
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
} {
  if (!isLiveSetConverted(document)) {
    return { errors: [], warnings: [] };
  }

  const elseIssues = validateEdgeElseAndGates(document);
  const errors = [...elseIssues.errors];
  const warnings = [...elseIssues.warnings];

  for (const beat of document.beats) {
    const isDialogLinesOnly =
      beat.kind === "dialog" && dialogEndingModeForBeat(beat) === "linesOnly";
    if (!BR24_FINISH_BEAT_KINDS.has(beat.kind) && !isDialogLinesOnly) {
      continue;
    }
    const outgoing = listBr24OutgoingBeatEdges(document, beat.id, beat.sceneId);
    const nonElse = outgoing.filter((edge) => edge.isElse !== true);
    warnings.push(...validateGatedPathOverlap(nonElse, beat.id));
  }

  return { errors, warnings };
}