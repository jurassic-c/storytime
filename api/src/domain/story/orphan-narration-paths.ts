import { isLiveSetConverted, type StoryDocument } from "@storytime/schema";

export type PruneOrphanNarrationPathsResult = {
  document: StoryDocument;
  removedEdgeIds: string[];
  changed: boolean;
};

function beatById(
  document: StoryDocument,
  beatId: string,
): StoryDocument["beats"][number] | undefined {
  return document.beats.find((beat) => beat.id === beatId);
}

function isChoiceBeatEdge(
  document: StoryDocument,
  path: StoryDocument["edges"]["beat"][number],
): boolean {
  if (path.kind === "choice") {
    return true;
  }
  const fromBeat = beatById(document, path.fromBeatId);
  return fromBeat?.kind === "choice";
}

function isNonChoiceNarrationPath(
  document: StoryDocument,
  path: StoryDocument["edges"]["beat"][number],
): boolean {
  if (isChoiceBeatEdge(document, path)) {
    return false;
  }
  const fromBeat = beatById(document, path.fromBeatId);
  return fromBeat?.kind === "narration";
}

export function followEdgeIdsReferenced(document: StoryDocument): Set<string> {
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

export function listOrphanNarrationPaths(
  document: StoryDocument,
): StoryDocument["edges"]["beat"] {
  if (isLiveSetConverted(document)) {
    return [];
  }
  const referenced = followEdgeIdsReferenced(document);
  return document.edges.beat.filter(
    (path) =>
      isNonChoiceNarrationPath(document, path) && !referenced.has(path.id),
  );
}

export function bumpStoryPatchVersion(version: string): string {
  const match = /^(\d+)\.(\d+)\.(\d+)(.*)?$/.exec(version.trim());
  if (!match) {
    return version;
  }
  const patch = Number(match[3]) + 1;
  const suffix = match[4] ?? "";
  return `${match[1]}.${match[2]}.${patch}${suffix}`;
}

export function pruneOrphanNarrationPaths(
  document: StoryDocument,
): PruneOrphanNarrationPathsResult {
  if (isLiveSetConverted(document)) {
    return { document, removedEdgeIds: [], changed: false };
  }
  const orphans = listOrphanNarrationPaths(document);
  if (orphans.length === 0) {
    return { document, removedEdgeIds: [], changed: false };
  }
  const orphanIds = new Set(orphans.map((path) => path.id));
  return {
    document: {
      ...document,
      version: bumpStoryPatchVersion(document.version),
      edges: {
        ...document.edges,
        beat: document.edges.beat.filter((path) => !orphanIds.has(path.id)),
      },
    },
    removedEdgeIds: orphans.map((path) => path.id),
    changed: true,
  };
}