import type { StoryGraphDocument } from "./story-document-types.js";
import { getBeatLayout } from "./editor-layout.js";
import { beatsForScene } from "./story-graph-mutations.js";

const MAX_NUDGE_TRIES = 24;
/** Approximate beat node footprint on the canvas (top-left anchored). */
export const ESTIMATED_NODE_WIDTH_PX = 160;
export const ESTIMATED_NODE_HEIGHT_PX = 80;
const NODE_BOX_MARGIN_PX = 12;

type Point = { x: number; y: number };
type BeatLayout = Record<string, Point>;

/** Layout positions used for add-beat collision (persisted hints + canvas fallbacks). */
export function beatLayoutForCollision(
  document: StoryGraphDocument,
  sceneId: string,
): BeatLayout {
  const persisted = getBeatLayout(document, sceneId);
  const layout: BeatLayout = { ...persisted };
  const beats = beatsForScene(document, sceneId);
  for (const [index, beat] of beats.entries()) {
    if (!layout[beat.id]) {
      layout[beat.id] = { x: 80 + index * 220, y: 180 };
    }
  }
  return layout;
}

function nodeBoxesOverlap(candidate: Point, existing: Point): boolean {
  const margin = NODE_BOX_MARGIN_PX;
  const candidateRight = candidate.x + ESTIMATED_NODE_WIDTH_PX;
  const candidateBottom = candidate.y + ESTIMATED_NODE_HEIGHT_PX;
  const existingRight = existing.x + ESTIMATED_NODE_WIDTH_PX;
  const existingBottom = existing.y + ESTIMATED_NODE_HEIGHT_PX;
  return !(
    candidateRight + margin < existing.x ||
    candidate.x > existingRight + margin ||
    candidateBottom + margin < existing.y ||
    candidate.y > existingBottom + margin
  );
}

function isOccupied(position: Point, layout: BeatLayout): boolean {
  for (const existing of Object.values(layout)) {
    if (nodeBoxesOverlap(position, existing)) {
      return true;
    }
  }
  return false;
}

/** Pick a flow-space position near `center`, nudging if another beat occupies the spot. */
export function nudgeBeatAddPosition(center: Point, layout: BeatLayout): Point {
  const stepX = ESTIMATED_NODE_WIDTH_PX + NODE_BOX_MARGIN_PX;
  const stepY = ESTIMATED_NODE_HEIGHT_PX + NODE_BOX_MARGIN_PX;
  for (let attempt = 0; attempt < MAX_NUDGE_TRIES; attempt += 1) {
    const column = attempt % 4;
    const row = Math.floor(attempt / 4);
    const candidate = {
      x: center.x + column * stepX,
      y: center.y + row * stepY,
    };
    if (!isOccupied(candidate, layout)) {
      return candidate;
    }
  }
  return center;
}