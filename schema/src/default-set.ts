import type { StoryDocument } from "./story-document.js";

export const DEFAULT_SET_PATH_ENUM_CAP = 64;

export type DefaultSetAuthoringResolution =
  | { status: "agreed"; setId?: string }
  | { status: "unreachable" }
  | { status: "disagreement" }
  | { status: "cap_exceeded" };

function beatsInScene(document: StoryDocument, sceneId: string): Set<string> {
  return new Set(
    document.beats.filter((beat) => beat.sceneId === sceneId).map((beat) => beat.id),
  );
}

function outgoingBeatIdsInScene(
  document: StoryDocument,
  sceneId: string,
  fromBeatId: string,
): string[] {
  const inScene = beatsInScene(document, sceneId);
  return document.edges.beat
    .filter(
      (edge) =>
        edge.fromBeatId === fromBeatId &&
        edge.toBeatId != null &&
        inScene.has(edge.toBeatId),
    )
    .map((edge) => edge.toBeatId!);
}

function readChangeActiveSetTargetId(
  beat: StoryDocument["beats"][number],
  attachedSetIds: Set<string>,
): string | undefined {
  if (beat.kind !== "changeActiveSet" || beat.body == null || typeof beat.body !== "object") {
    return undefined;
  }
  const setId = (beat.body as { setId?: string }).setId;
  if (typeof setId !== "string" || setId.length === 0) {
    return undefined;
  }
  if (!attachedSetIds.has(setId)) {
    return undefined;
  }
  return setId;
}

function defaultSetIdOnPath(
  document: StoryDocument,
  sceneId: string,
  pathBeatIds: string[],
  attachedSetIds: Set<string>,
): string | undefined {
  const scene = document.scenes.find((item) => item.id === sceneId);
  for (let index = pathBeatIds.length - 2; index >= 0; index -= 1) {
    const beatId = pathBeatIds[index]!;
    const beat = document.beats.find((item) => item.id === beatId);
    if (!beat || beat.sceneId !== sceneId) {
      continue;
    }
    const cutSetId = readChangeActiveSetTargetId(beat, attachedSetIds);
    if (cutSetId) {
      return cutSetId;
    }
  }

  const activeSetId = scene?.activeSetId;
  if (
    typeof activeSetId === "string" &&
    activeSetId.length > 0 &&
    attachedSetIds.has(activeSetId)
  ) {
    return activeSetId;
  }

  return undefined;
}

export function enumerateEntryPaths(
  document: StoryDocument,
  sceneId: string,
  beatId: string,
  cap: number,
): { paths: string[][]; capExceeded: boolean } {
  const scene = document.scenes.find((item) => item.id === sceneId);
  if (!scene?.entryBeatId) {
    return { paths: [], capExceeded: false };
  }

  const entryBeatId = scene.entryBeatId;
  if (entryBeatId === beatId) {
    return { paths: [[beatId]], capExceeded: false };
  }

  const paths: string[][] = [];
  let capExceeded = false;
  const stack: { currentId: string; path: string[] }[] = [
    { currentId: entryBeatId, path: [entryBeatId] },
  ];

  while (stack.length > 0) {
    const { currentId, path } = stack.pop()!;
    if (currentId === beatId) {
      paths.push(path);
      if (paths.length >= cap) {
        capExceeded = true;
        break;
      }
      continue;
    }

    const nextIds = outgoingBeatIdsInScene(document, sceneId, currentId);
    for (const nextId of nextIds) {
      if (path.includes(nextId)) {
        continue;
      }
      stack.push({ currentId: nextId, path: [...path, nextId] });
    }
  }

  return { paths, capExceeded };
}

export function resolveDefaultSetForAuthoring(
  document: StoryDocument,
  sceneId: string,
  beatId: string,
  cap: number = DEFAULT_SET_PATH_ENUM_CAP,
): DefaultSetAuthoringResolution {
  const scene = document.scenes.find((item) => item.id === sceneId);
  if (!scene) {
    return { status: "unreachable" };
  }

  const attachedSetIds = new Set(scene.attachedSetIds ?? []);
  const { paths, capExceeded } = enumerateEntryPaths(document, sceneId, beatId, cap);

  if (capExceeded) {
    return { status: "cap_exceeded" };
  }

  if (paths.length === 0) {
    return { status: "unreachable" };
  }

  const setIds = paths.map((pathBeatIds) =>
    defaultSetIdOnPath(document, sceneId, pathBeatIds, attachedSetIds),
  );
  const distinct = new Set(setIds);
  if (distinct.size > 1) {
    return { status: "disagreement" };
  }

  return { status: "agreed", setId: setIds[0] };
}

/**
 * Authoring default Set for enter/leave/move pickers on a beat.
 * Returns a Set id when all entry paths agree; null when branches disagree or
 * path enumeration hits the cap; undefined when unreachable from scene entry.
 */
export function defaultSetIdForAuthoring(
  document: StoryDocument,
  sceneId: string,
  beatId: string,
): string | null | undefined {
  const resolution = resolveDefaultSetForAuthoring(document, sceneId, beatId);
  if (resolution.status === "agreed") {
    return resolution.setId;
  }
  if (resolution.status === "disagreement" || resolution.status === "cap_exceeded") {
    return null;
  }
  return undefined;
}