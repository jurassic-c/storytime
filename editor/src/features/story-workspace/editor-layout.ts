import type { StoryGraphDocument } from "./story-document-types.js";

export type LayoutPosition = { x: number; y: number };

export type ActSceneLayoutMap = Record<string, LayoutPosition>;

export type BeatLayoutMap = Record<string, LayoutPosition>;

export const BEAT_PATH_ANCHORS = [
  "n",
  "ne",
  "e",
  "se",
  "s",
  "sw",
  "w",
  "nw",
] as const;

export type BeatPathAnchor = (typeof BEAT_PATH_ANCHORS)[number];

export type BeatPathAnchorPair = { from: BeatPathAnchor; to: BeatPathAnchor };

export type BeatPathAnchorMap = Record<string, BeatPathAnchorPair>;

const BEAT_PATH_ANCHOR_SET = new Set<string>(BEAT_PATH_ANCHORS);

export function isBeatPathAnchor(value: unknown): value is BeatPathAnchor {
  return typeof value === "string" && BEAT_PATH_ANCHOR_SET.has(value);
}

function parseAnchorPair(value: unknown): BeatPathAnchorPair | undefined {
  if (value == null || typeof value !== "object") {
    return undefined;
  }
  const record = value as Record<string, unknown>;
  const from = isBeatPathAnchor(record.from) ? record.from : undefined;
  const to = isBeatPathAnchor(record.to) ? record.to : undefined;
  if (!from || !to) {
    return undefined;
  }
  return { from, to };
}

function readRawBeatPathLayout(
  document: StoryGraphDocument,
): Record<string, unknown> {
  const hints = document.clientHints as
    | { editor?: { layout?: { beatPath?: Record<string, unknown> } } }
    | undefined;
  return hints?.editor?.layout?.beatPath ?? {};
}

export function resolveBeatPathAnchor(
  document: StoryGraphDocument,
  pathId: string,
  end: "from" | "to",
): BeatPathAnchor {
  const pair = getBeatPathAnchors(document)[pathId];
  if (!pair) {
    return end === "from" ? "e" : "w";
  }
  return end === "from" ? pair.from : pair.to;
}

export function getActSceneLayout(document: StoryGraphDocument): ActSceneLayoutMap {
  const hints = document.clientHints as
    | { editor?: { layout?: { actScene?: ActSceneLayoutMap } } }
    | undefined;
  return hints?.editor?.layout?.actScene ?? {};
}

export function withActSceneLayout(
  document: StoryGraphDocument,
  layout: ActSceneLayoutMap,
): StoryGraphDocument {
  const prior = (document.clientHints ?? {}) as Record<string, unknown>;
  const editor = (prior.editor ?? {}) as Record<string, unknown>;
  const priorLayout = (editor.layout ?? {}) as Record<string, unknown>;
  return {
    ...document,
    clientHints: {
      ...prior,
      editor: {
        ...editor,
        layout: {
          ...priorLayout,
          actScene: layout,
        },
      },
    },
  };
}

export function setActSceneNodePosition(
  document: StoryGraphDocument,
  nodeId: string,
  position: LayoutPosition,
): StoryGraphDocument {
  const layout = { ...getActSceneLayout(document), [nodeId]: position };
  return withActSceneLayout(document, layout);
}

export function getBeatLayout(
  document: StoryGraphDocument,
  sceneId: string,
): BeatLayoutMap {
  const hints = document.clientHints as
    | { editor?: { layout?: { beat?: Record<string, BeatLayoutMap> } } }
    | undefined;
  return hints?.editor?.layout?.beat?.[sceneId] ?? {};
}

export function withBeatLayout(
  document: StoryGraphDocument,
  sceneId: string,
  layout: BeatLayoutMap,
): StoryGraphDocument {
  const prior = (document.clientHints ?? {}) as Record<string, unknown>;
  const editor = (prior.editor ?? {}) as Record<string, unknown>;
  const priorLayout = (editor.layout ?? {}) as Record<string, unknown>;
  const priorBeatLayouts = (priorLayout.beat ?? {}) as Record<string, BeatLayoutMap>;
  return {
    ...document,
    clientHints: {
      ...prior,
      editor: {
        ...editor,
        layout: {
          ...priorLayout,
          beat: {
            ...priorBeatLayouts,
            [sceneId]: layout,
          },
        },
      },
    },
  };
}

export function setBeatNodePosition(
  document: StoryGraphDocument,
  sceneId: string,
  beatId: string,
  position: LayoutPosition,
): StoryGraphDocument {
  const layout = { ...getBeatLayout(document, sceneId), [beatId]: position };
  return withBeatLayout(document, sceneId, layout);
}

export function removeBeatNodeLayout(
  document: StoryGraphDocument,
  sceneId: string,
  beatId: string,
): StoryGraphDocument {
  const layout = { ...getBeatLayout(document, sceneId) };
  delete layout[beatId];
  return withBeatLayout(document, sceneId, layout);
}

export function getBeatPathAnchors(document: StoryGraphDocument): BeatPathAnchorMap {
  const raw = readRawBeatPathLayout(document);
  const result: BeatPathAnchorMap = {};
  for (const [pathId, value] of Object.entries(raw)) {
    const pair = parseAnchorPair(value);
    if (pair) {
      result[pathId] = pair;
    }
  }
  return result;
}

export function withBeatPathAnchors(
  document: StoryGraphDocument,
  map: BeatPathAnchorMap,
): StoryGraphDocument {
  const prior = (document.clientHints ?? {}) as Record<string, unknown>;
  const editor = (prior.editor ?? {}) as Record<string, unknown>;
  const priorLayout = (editor.layout ?? {}) as Record<string, unknown>;
  return {
    ...document,
    clientHints: {
      ...prior,
      editor: {
        ...editor,
        layout: {
          ...priorLayout,
          beatPath: map,
        },
      },
    },
  };
}

export function setBeatPathAnchors(
  document: StoryGraphDocument,
  pathId: string,
  anchors: BeatPathAnchorPair,
): StoryGraphDocument {
  const map = { ...getBeatPathAnchors(document), [pathId]: anchors };
  return withBeatPathAnchors(document, map);
}

export function removeBeatPathAnchors(
  document: StoryGraphDocument,
  pathIds: string | string[],
): StoryGraphDocument {
  const ids = Array.isArray(pathIds) ? pathIds : [pathIds];
  const map = { ...getBeatPathAnchors(document) };
  for (const pathId of ids) {
    delete map[pathId];
  }
  return withBeatPathAnchors(document, map);
}

export function pruneBeatPathAnchors(document: StoryGraphDocument): StoryGraphDocument {
  const validPathIds = new Set(document.edges.beat.map((path) => path.id));
  const map = getBeatPathAnchors(document);
  const pruned: BeatPathAnchorMap = {};
  for (const [pathId, pair] of Object.entries(map)) {
    if (validPathIds.has(pathId)) {
      pruned[pathId] = pair;
    }
  }
  if (Object.keys(pruned).length === Object.keys(map).length) {
    return document;
  }
  return withBeatPathAnchors(document, pruned);
}

export function removeSceneLayoutHints(
  document: StoryGraphDocument,
  sceneId: string,
): StoryGraphDocument {
  const actLayout = { ...getActSceneLayout(document) };
  delete actLayout[sceneId];

  const prior = (document.clientHints ?? {}) as Record<string, unknown>;
  const editor = (prior.editor ?? {}) as Record<string, unknown>;
  const priorLayout = (editor.layout ?? {}) as Record<string, unknown>;
  const priorBeatLayouts = (priorLayout.beat ?? {}) as Record<string, BeatLayoutMap>;
  const { [sceneId]: _removedBeat, ...beatLayouts } = priorBeatLayouts;

  return {
    ...document,
    clientHints: {
      ...prior,
      editor: {
        ...editor,
        layout: {
          ...priorLayout,
          actScene: actLayout,
          beat: beatLayouts,
        },
      },
    },
  };
}