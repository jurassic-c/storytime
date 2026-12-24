import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  dismissPlacementEmphasisBanner,
  placementEmphasisStorageKey,
  readPlacementEmphasisDismissedActiveSetId,
  shouldShowPlacementEmphasisBanner,
} from "./placement-emphasis-banner.js";

describe("placement-emphasis-banner", () => {
  const storyId = "story-1";
  const sceneId = "scene-a";
  const activeSetId = "booth_closeup";

  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    sessionStorage.clear();
  });

  it("shows banner when emphasis matches active set and is not dismissed", () => {
    expect(
      shouldShowPlacementEmphasisBanner(storyId, sceneId, activeSetId, activeSetId),
    ).toBe(true);
  });

  it("hides banner when emphasis active set id differs from scene active set", () => {
    expect(
      shouldShowPlacementEmphasisBanner(storyId, sceneId, activeSetId, "diner_lobby"),
    ).toBe(false);
  });

  it("hides banner after dismiss for the same active set", () => {
    dismissPlacementEmphasisBanner(storyId, sceneId, activeSetId);
    expect(readPlacementEmphasisDismissedActiveSetId(storyId, sceneId)).toBe(activeSetId);
    expect(
      shouldShowPlacementEmphasisBanner(storyId, sceneId, activeSetId, activeSetId),
    ).toBe(false);
  });

  it("shows banner again when active set changes after dismiss", () => {
    dismissPlacementEmphasisBanner(storyId, sceneId, activeSetId);
    const nextActiveSetId = "diner_lobby";
    expect(
      shouldShowPlacementEmphasisBanner(storyId, sceneId, nextActiveSetId, nextActiveSetId),
    ).toBe(true);
    expect(placementEmphasisStorageKey(storyId, sceneId)).toContain(storyId);
  });
});