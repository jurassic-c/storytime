const STORAGE_PREFIX = "storytime:placement-emphasis:";

export function placementEmphasisStorageKey(storyId: string, sceneId: string): string {
  return `${STORAGE_PREFIX}${storyId}:${sceneId}`;
}

export function readPlacementEmphasisDismissedActiveSetId(
  storyId: string,
  sceneId: string,
): string | null {
  if (typeof sessionStorage === "undefined") {
    return null;
  }
  return sessionStorage.getItem(placementEmphasisStorageKey(storyId, sceneId));
}

export function dismissPlacementEmphasisBanner(
  storyId: string,
  sceneId: string,
  activeSetId: string,
): void {
  if (typeof sessionStorage === "undefined") {
    return;
  }
  sessionStorage.setItem(placementEmphasisStorageKey(storyId, sceneId), activeSetId);
}

export function shouldShowPlacementEmphasisBanner(
  storyId: string,
  sceneId: string,
  activeSetId: string | null | undefined,
  emphasisActiveSetId: string | null,
): boolean {
  if (!storyId || !activeSetId || !emphasisActiveSetId || emphasisActiveSetId !== activeSetId) {
    return false;
  }
  const dismissed = readPlacementEmphasisDismissedActiveSetId(storyId, sceneId);
  return dismissed !== activeSetId;
}