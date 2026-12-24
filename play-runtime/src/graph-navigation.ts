import type { StoryDocument } from "@storytime/schema";

export type PlayPosition = StoryDocument["entry"];

export function resolvePlayPosition(
  document: StoryDocument,
  position: PlayPosition,
): {
  act: StoryDocument["acts"][number];
  scene: StoryDocument["scenes"][number];
  beat: StoryDocument["beats"][number];
} {
  const act = document.acts.find((item) => item.id === position.actId);
  const scene = document.scenes.find((item) => item.id === position.sceneId);
  const beat = document.beats.find((item) => item.id === position.beatId);

  if (!act || !scene || !beat) {
    throw new Error("Play position does not resolve in story graph");
  }

  return { act, scene, beat };
}

export function resolveActIdForScene(
  document: StoryDocument,
  sceneId: string,
): string {
  const edge = document.edges.actScene.find((item) => item.toSceneId === sceneId);
  if (edge) {
    return edge.fromActId;
  }
  const sceneExists = document.scenes.some((item) => item.id === sceneId);
  if (!sceneExists) {
    throw new Error(`Scene not found: ${sceneId}`);
  }
  if (document.acts.length === 1) {
    return document.acts[0]!.id;
  }
  throw new Error(`Scene is not linked to an act: ${sceneId}`);
}

export function positionForBeatId(
  document: StoryDocument,
  beatId: string,
): PlayPosition {
  const beat = document.beats.find((item) => item.id === beatId);
  if (!beat) {
    throw new Error(`Beat not found: ${beatId}`);
  }
  return {
    actId: resolveActIdForScene(document, beat.sceneId),
    sceneId: beat.sceneId,
    beatId,
  };
}

export function listOutgoingChoiceOptions(
  document: StoryDocument,
  fromBeatId: string,
): Array<{ edgeId: string; label: string }> {
  return document.edges.beat
    .filter((edge) => edge.fromBeatId === fromBeatId && edge.toBeatId != null)
    .map((edge) => ({
      edgeId: edge.id,
      label: edge.label?.trim() || "—",
    }));
}

/**
 * Outgoing in-scene beat edges for auto-advance after changeActiveSet (T-01).
 */
export function selectAutoAdvanceBeatEdge(
  document: StoryDocument,
  fromBeatId: string,
  sceneId: string,
): StoryDocument["edges"]["beat"][number] | null {
  const candidates = document.edges.beat.filter(
    (edge) => edge.fromBeatId === fromBeatId && edge.toBeatId != null && edge.toBeatId !== "",
  );

  const inScene = candidates.filter((edge) => {
    const target = document.beats.find((beat) => beat.id === edge.toBeatId);
    return target?.sceneId === sceneId;
  });

  if (inScene.length === 0) {
    return null;
  }
  if (inScene.length === 1) {
    return inScene[0]!;
  }

  const sorted = [...inScene].sort((left, right) => left.id.localeCompare(right.id));
  return sorted[0]!;
}

function readBodyText(beat: StoryDocument["beats"][number]): string | null {
  if (beat.body == null || typeof beat.body !== "object") {
    return null;
  }
  const text = (beat.body as { text?: unknown }).text;
  if (typeof text !== "string") {
    return null;
  }
  const trimmed = text.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function readNarrationText(beat: StoryDocument["beats"][number]): string | null {
  if (beat.kind !== "narration" && beat.kind !== "choice") {
    return null;
  }
  return readBodyText(beat);
}