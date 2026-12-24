import { readLiveSetBody, type StoryDocument } from "@storytime/schema";

export function listLiveSetBeatIdsInScene(
  document: StoryDocument,
  sceneId: string,
): string[] {
  return document.beats
    .filter((beat) => beat.sceneId === sceneId && beat.kind === "liveSet")
    .map((beat) => beat.id);
}

export function createArmedLiveSetSet(
  document: StoryDocument,
  sceneId: string,
): Set<string> {
  return new Set(listLiveSetBeatIdsInScene(document, sceneId));
}

export function isLiveSetBeatEmpty(
  document: StoryDocument,
  liveSetBeatId: string,
): boolean {
  const beat = document.beats.find((item) => item.id === liveSetBeatId);
  if (!beat || beat.kind !== "liveSet") {
    return true;
  }
  return readLiveSetBody(beat).listeners.length === 0;
}