import { describe, expect, it } from "vitest";

import { buildStoryResourceActions } from "./story-affordance-service.js";

describe("buildStoryResourceActions", () => {
  it("includes updateStory when the principal may edit", () => {
    const actions = buildStoryResourceActions({
      publicApiPrefix: "/api",
      storyId: "story-1",
      canUpdate: true,
    });
    expect(actions.map((action) => action.name)).toEqual([
      "openStory",
      "updateStory",
    ]);
  });

  it("omits updateStory for non-owners", () => {
    const actions = buildStoryResourceActions({
      publicApiPrefix: "/api",
      storyId: "story-1",
      canUpdate: false,
    });
    expect(actions.map((action) => action.name)).toEqual(["openStory"]);
  });

  it("omits play when the story is not play-ready", () => {
    const actions = buildStoryResourceActions({
      publicApiPrefix: "/api",
      storyId: "story-1",
      canUpdate: true,
      playReady: false,
    });
    expect(actions.map((action) => action.name)).toEqual([
      "openStory",
      "updateStory",
    ]);
  });

  it("includes play with the same href as openStory when play-ready", () => {
    const actions = buildStoryResourceActions({
      publicApiPrefix: "/api",
      storyId: "story-1",
      canUpdate: true,
      playReady: true,
    });
    expect(actions.map((action) => action.name)).toEqual([
      "openStory",
      "updateStory",
      "play",
    ]);
    const openStory = actions.find((action) => action.name === "openStory");
    const play = actions.find((action) => action.name === "play");
    expect(openStory?.href).toBe("/api/stories/story-1");
    expect(play).toEqual({
      name: "play",
      method: "GET",
      href: "/api/stories/story-1",
    });
  });
});