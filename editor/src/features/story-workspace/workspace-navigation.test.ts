/** @vitest-environment node */
import { describe, expect, it } from "vitest";

import {
  buildBeatEditorPath,
  buildBeatSceneMismatchGraphPath,
  buildHighlightExitPath,
  buildCharacterEditorPath,
  buildSceneBeatGraphPath,
  characterEditorBackLink,
  decideOpenBeatNavigation,
  planBeatEditorOpenSteps,
} from "./workspace-navigation.js";

describe("workspace-navigation", () => {
  it("builds character editor path", () => {
    expect(buildCharacterEditorPath("story-1", "scene-a", "alice")).toBe(
      "/stories/story-1/scenes/scene-a/characters/alice",
    );
  });

  it("resolves character editor back links from returnTo", () => {
    expect(characterEditorBackLink("story-1", "scene-a")).toEqual({
      href: "/stories/story-1/scenes/scene-a/beats",
      label: "← Back to scene graph",
    });
    expect(
      characterEditorBackLink("story-1", "scene-a", {
        kind: "beat",
        beatId: "beat-2",
      }),
    ).toEqual({
      href: "/stories/story-1/scenes/scene-a/beats/beat-2",
      label: "← Back to beat",
    });
  });

  it("builds beat editor and scene graph paths", () => {
    expect(buildBeatEditorPath("story-1", "scene-a", "beat-9")).toBe(
      "/stories/story-1/scenes/scene-a/beats/beat-9",
    );
    expect(buildSceneBeatGraphPath("story-1", "scene-a")).toBe(
      "/stories/story-1/scenes/scene-a/beats",
    );
  });

  it("pushes when opening from the scene graph", () => {
    const decision = decideOpenBeatNavigation({
      storyId: "story-1",
      surface: "scene-graph",
      routeSceneId: "scene-a",
      targetBeatId: "beat-2",
      targetSceneId: "scene-a",
    });
    expect(decision).toEqual({
      path: "/stories/story-1/scenes/scene-a/beats/beat-2",
      replace: false,
    });
  });

  it("returns scene graph path for back navigation from beat editor", () => {
    expect(buildSceneBeatGraphPath("story-42", "scene-z")).toBe(
      "/stories/story-42/scenes/scene-z/beats",
    );
  });

  it("replaces when opening another beat in the same scene from beat editor", () => {
    const decision = decideOpenBeatNavigation({
      storyId: "story-1",
      surface: "beat-editor",
      routeSceneId: "scene-a",
      targetBeatId: "beat-3",
      targetSceneId: "scene-a",
    });
    expect(decision).toEqual({
      path: "/stories/story-1/scenes/scene-a/beats/beat-3",
      replace: true,
    });
  });

  it("pushes when opening a beat in another scene from beat editor", () => {
    const decision = decideOpenBeatNavigation({
      storyId: "story-1",
      surface: "beat-editor",
      routeSceneId: "scene-a",
      targetBeatId: "beat-9",
      targetSceneId: "scene-b",
    });
    expect(decision).toEqual({
      path: "/stories/story-1/scenes/scene-b/beats/beat-9",
      replace: false,
    });
  });

  it("uses target sceneId when opening from scene graph on a foreign-scene beat (T-17)", () => {
    const decision = decideOpenBeatNavigation({
      storyId: "story-1",
      surface: "scene-graph",
      routeSceneId: "scene-a",
      targetBeatId: "beat-remote",
      targetSceneId: "scene-b",
    });
    expect(decision.path).toBe("/stories/story-1/scenes/scene-b/beats/beat-remote");
    expect(decision.replace).toBe(false);
  });

  it("builds BR-18 highlight exit paths to the scene beat graph", () => {
    expect(buildHighlightExitPath("story-1", "scene-z")).toBe(
      "/stories/story-1/scenes/scene-z/beats",
    );
  });

  it("builds scene graph path for beat scene mismatch recovery (T-11)", () => {
    expect(buildBeatSceneMismatchGraphPath("story-9", "scene-real")).toBe(
      "/stories/story-9/scenes/scene-real/beats",
    );
  });

  it("plans replace-only step when swapping beats in the same scene from beat editor", () => {
    expect(
      planBeatEditorOpenSteps({
        storyId: "story-1",
        surface: "beat-editor",
        routeSceneId: "scene-a",
        targetBeatId: "beat-2",
        targetSceneId: "scene-a",
      }),
    ).toEqual([
      {
        path: "/stories/story-1/scenes/scene-a/beats/beat-2",
        replace: true,
      },
    ]);
  });

  it("plans scene-graph replace then push for cross-scene open from beat editor (T-18)", () => {
    expect(
      planBeatEditorOpenSteps({
        storyId: "story-1",
        surface: "beat-editor",
        routeSceneId: "scene-a",
        targetBeatId: "beat-9",
        targetSceneId: "scene-b",
      }),
    ).toEqual([
      {
        path: "/stories/story-1/scenes/scene-a/beats",
        replace: true,
      },
      { path: "/stories/story-1/scenes/scene-b/beats/beat-9" },
    ]);
  });

  it("plans a single push when opening from the scene graph", () => {
    expect(
      planBeatEditorOpenSteps({
        storyId: "story-1",
        surface: "scene-graph",
        routeSceneId: "scene-a",
        targetBeatId: "beat-1",
        targetSceneId: "scene-a",
      }),
    ).toEqual([{ path: "/stories/story-1/scenes/scene-a/beats/beat-1" }]);
  });
});