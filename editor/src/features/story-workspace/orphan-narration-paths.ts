import { isConvertedStoryDocument } from "./live-set-editor.js";
import type { StoryGraphDocument } from "./story-document-types.js";

function beatById(
  document: StoryGraphDocument,
  beatId: string,
): StoryGraphDocument["beats"][number] | undefined {
  return document.beats.find((beat) => beat.id === beatId);
}

function isChoiceBeatEdge(
  document: StoryGraphDocument,
  path: StoryGraphDocument["edges"]["beat"][number],
): boolean {
  if (path.kind === "choice") {
    return true;
  }
  const fromBeat = beatById(document, path.fromBeatId);
  return fromBeat?.kind === "choice";
}

function isNonChoiceNarrationOutgoingPath(
  document: StoryGraphDocument,
  path: StoryGraphDocument["edges"]["beat"][number],
): boolean {
  if (path.fromBeatId === undefined) {
    return false;
  }
  if (isChoiceBeatEdge(document, path)) {
    return false;
  }
  const fromBeat = beatById(document, path.fromBeatId);
  return fromBeat?.kind === "narration";
}

export function followEdgeIdsReferenced(document: StoryGraphDocument): Set<string> {
  const referenced = new Set<string>();
  for (const beat of document.beats) {
    for (const reaction of beat.reactions ?? []) {
      for (const action of reaction.do) {
        if (action.op === "followEdge") {
          referenced.add(action.edgeId);
        }
      }
    }
  }
  return referenced;
}

function isNonChoiceNarrationPath(
  document: StoryGraphDocument,
  path: StoryGraphDocument["edges"]["beat"][number],
): boolean {
  if (isChoiceBeatEdge(document, path)) {
    return false;
  }
  const fromBeat = beatById(document, path.fromBeatId);
  return fromBeat?.kind === "narration";
}

export function listOrphanNarrationPaths(
  document: StoryGraphDocument,
): StoryGraphDocument["edges"]["beat"] {
  if (isConvertedStoryDocument(document)) {
    return [];
  }
  const referenced = followEdgeIdsReferenced(document);
  return document.edges.beat.filter(
    (path) =>
      isNonChoiceNarrationPath(document, path) && !referenced.has(path.id),
  );
}

export function pruneUnreferencedNarrationEdges(
  document: StoryGraphDocument,
): StoryGraphDocument {
  const orphans = listOrphanNarrationPaths(document);
  if (orphans.length === 0) {
    return document;
  }
  const orphanIds = new Set(orphans.map((path) => path.id));
  return {
    ...document,
    edges: {
      ...document.edges,
      beat: document.edges.beat.filter((path) => !orphanIds.has(path.id)),
    },
  };
}

export function pruneUnreferencedOutgoingNarrationEdgesFromBeat(
  document: StoryGraphDocument,
  fromBeatId: string,
): StoryGraphDocument {
  if (isConvertedStoryDocument(document)) {
    return document;
  }
  const fromBeat = beatById(document, fromBeatId);
  if (!fromBeat || fromBeat.kind !== "narration") {
    return document;
  }
  const referenced = followEdgeIdsReferenced(document);
  const nextBeatEdges = document.edges.beat.filter((path) => {
    if (path.fromBeatId !== fromBeatId) {
      return true;
    }
    if (!isNonChoiceNarrationOutgoingPath(document, path)) {
      return true;
    }
    return referenced.has(path.id);
  });
  if (nextBeatEdges.length === document.edges.beat.length) {
    return document;
  }
  return {
    ...document,
    edges: {
      ...document.edges,
      beat: nextBeatEdges,
    },
  };
}