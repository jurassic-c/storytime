export function buildSceneBeatGraphPath(storyId: string, sceneId: string): string {
  return `/stories/${storyId}/scenes/${sceneId}/beats`;
}

export function buildSceneRulesPath(storyId: string, sceneId: string): string {
  return `/stories/${storyId}/scenes/${sceneId}/scene-rules`;
}

export function buildBeatEditorPath(
  storyId: string,
  sceneId: string,
  beatId: string,
): string {
  return `/stories/${storyId}/scenes/${sceneId}/beats/${beatId}`;
}

export function buildSetEditorPath(
  storyId: string,
  sceneId: string,
  setId: string,
): string {
  return `/stories/${storyId}/scenes/${sceneId}/sets/${setId}`;
}

export function buildCharacterEditorPath(
  storyId: string,
  sceneId: string,
  characterId: string,
): string {
  return `/stories/${storyId}/scenes/${sceneId}/characters/${characterId}`;
}

export function buildLocationEditorPath(
  storyId: string,
  sceneId: string,
  setId: string,
  locationId: string,
): string {
  return `/stories/${storyId}/scenes/${sceneId}/sets/${setId}/locations/${locationId}`;
}

export type LocationEditorReturnTo = { kind: "set" } | { kind: "scene-graph" };

export type LocationEditorLocationState = {
  returnTo?: LocationEditorReturnTo;
  focusLocationName?: boolean;
};

export function locationEditorBackLink(
  storyId: string,
  sceneId: string,
  setId: string,
  returnTo?: LocationEditorReturnTo,
): { href: string; label: string } {
  if (returnTo?.kind === "scene-graph") {
    return {
      href: buildSceneBeatGraphPath(storyId, sceneId),
      label: "← Back to scene graph",
    };
  }
  return {
    href: buildSetEditorPath(storyId, sceneId, setId),
    label: "← Back to set",
  };
}

export type CharacterEditorReturnTo =
  | { kind: "scene-graph" }
  | { kind: "beat"; beatId: string };

export type CharacterEditorLocationState = {
  returnTo?: CharacterEditorReturnTo;
  focusCharacterName?: boolean;
};

export function characterEditorBackLink(
  storyId: string,
  sceneId: string,
  returnTo?: CharacterEditorReturnTo,
): { href: string; label: string } {
  if (returnTo?.kind === "beat") {
    return {
      href: buildBeatEditorPath(storyId, sceneId, returnTo.beatId),
      label: "← Back to beat",
    };
  }
  return {
    href: buildSceneBeatGraphPath(storyId, sceneId),
    label: "← Back to scene graph",
  };
}

export type OpenBeatSurface = "scene-graph" | "beat-editor";

export type DecideOpenBeatNavigationInput = {
  storyId: string;
  surface: OpenBeatSurface;
  routeSceneId: string;
  targetBeatId: string;
  targetSceneId: string;
};

export type OpenBeatNavigationDecision = {
  path: string;
  replace: boolean;
};

export type BeatEditorOpenStep = {
  path: string;
  replace?: boolean;
};

/**
 * Scene-graph Open beat always pushes (T-16). Beat-editor same-scene swaps use replace (T-16).
 * Cross-scene opens from beat editor replace the current beat URL with the route scene graph
 * before pushing the target beat editor so Browser Back lands on a scene graph (T-18).
 */
export function decideOpenBeatNavigation(
  input: DecideOpenBeatNavigationInput,
): OpenBeatNavigationDecision {
  const path = buildBeatEditorPath(
    input.storyId,
    input.targetSceneId,
    input.targetBeatId,
  );
  if (input.surface === "scene-graph") {
    return { path, replace: false };
  }
  const sameScene = input.targetSceneId === input.routeSceneId;
  return { path, replace: sameScene };
}

export function buildHighlightExitPath(
  storyId: string,
  targetSceneId: string,
): string {
  return buildSceneBeatGraphPath(storyId, targetSceneId);
}

export function planBeatEditorOpenSteps(
  input: DecideOpenBeatNavigationInput,
): BeatEditorOpenStep[] {
  const decision = decideOpenBeatNavigation(input);
  if (input.surface === "scene-graph") {
    return [{ path: decision.path }];
  }
  const crossScene = input.targetSceneId !== input.routeSceneId;
  if (crossScene) {
    return [
      {
        path: buildSceneBeatGraphPath(input.storyId, input.routeSceneId),
        replace: true,
      },
      { path: decision.path },
    ];
  }
  return [{ path: decision.path, replace: decision.replace }];
}

export function buildBeatSceneMismatchGraphPath(
  storyId: string,
  beatSceneId: string,
): string {
  return buildSceneBeatGraphPath(storyId, beatSceneId);
}