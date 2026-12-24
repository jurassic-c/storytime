import type { StoryDocument, StoryEffect } from "@storytime/schema";

import { evaluateEdgeAvailable } from "./gate-evaluator.js";
import type { LiveState } from "./live-state-bootstrap.js";
import {
  PLAYTEST_AMBIGUOUS_TRAVERSAL_MESSAGE,
  PLAYTEST_NO_OUTGOING_PATH_MESSAGE,
  PlaytestError,
} from "./playtest-error.js";

export type FinishNonLiveSetBeatDeps = {
  enterBeat: (beatId: string, pathEffects?: StoryEffect[]) => void;
  liveState: LiveState;
};

function sceneLocalOutgoingBeatEdges(
  document: StoryDocument,
  fromBeatId: string,
  sceneId: string,
): StoryDocument["edges"]["beat"] {
  const fromBeat = document.beats.find((beat) => beat.id === fromBeatId);
  if (!fromBeat) {
    return [];
  }
  return document.edges.beat.filter((edge) => {
    if (edge.fromBeatId !== fromBeatId || edge.toBeatId == null || edge.toBeatId === "") {
      return false;
    }
    const target = document.beats.find((beat) => beat.id === edge.toBeatId);
    return target?.sceneId === sceneId;
  });
}

export function listPassingOutgoingBeatEdges(
  document: StoryDocument,
  fromBeatId: string,
  sceneId: string,
  liveState: LiveState,
): StoryDocument["edges"]["beat"] {
  return sceneLocalOutgoingBeatEdges(document, fromBeatId, sceneId).filter((edge) => {
    if (edge.isElse === true) {
      return false;
    }
    return evaluateEdgeAvailable(edge, liveState).available;
  });
}

export function selectOutgoingBeatEdge(
  document: StoryDocument,
  fromBeatId: string,
  sceneId: string,
  liveState: LiveState,
  beatTitle: string,
): { edge: StoryDocument["edges"]["beat"][number]; via: "gated" | "else" } {
  const outgoing = sceneLocalOutgoingBeatEdges(document, fromBeatId, sceneId);
  const elseEdges = outgoing.filter((edge) => edge.isElse === true);
  const nonElse = outgoing.filter((edge) => edge.isElse !== true);
  const passing = nonElse.filter(
    (edge) => evaluateEdgeAvailable(edge, liveState).available,
  );

  if (passing.length > 1) {
    throw new PlaytestError(
      PLAYTEST_AMBIGUOUS_TRAVERSAL_MESSAGE,
      "ambiguous_beat_traversal",
    );
  }
  if (passing.length === 1) {
    return { edge: passing[0]!, via: "gated" };
  }
  if (elseEdges.length === 1) {
    return { edge: elseEdges[0]!, via: "else" };
  }
  if (elseEdges.length > 1) {
    throw new PlaytestError(
      PLAYTEST_AMBIGUOUS_TRAVERSAL_MESSAGE,
      "ambiguous_beat_traversal",
    );
  }
  throw new PlaytestError(
    PLAYTEST_NO_OUTGOING_PATH_MESSAGE(beatTitle),
    "no_outgoing_beat_edge",
  );
}

export function finishNonLiveSetBeat(
  document: StoryDocument,
  fromBeatId: string,
  sceneId: string,
  beatTitle: string,
  deps: FinishNonLiveSetBeatDeps,
): void {
  const { edge } = selectOutgoingBeatEdge(
    document,
    fromBeatId,
    sceneId,
    deps.liveState,
    beatTitle,
  );
  deps.enterBeat(edge.toBeatId!, edge.effects);
}