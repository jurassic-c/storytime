import { describe, expect, it } from "vitest";

import { SCENE_HEARABLE_EVENTS } from "./scene-hearable-events.js";

describe("SCENE_HEARABLE_EVENTS", () => {
  it("lists six scene-hearable events and excludes scene.start", () => {
    expect(SCENE_HEARABLE_EVENTS).toHaveLength(6);
    const codes = SCENE_HEARABLE_EVENTS.map((entry) => entry.code);
    expect(codes).not.toContain("scene.start");
    expect(codes).toEqual([
      "characterEnteredSetLocation",
      "characterEnteredSet",
      "characterLeftSet",
      "timer.completed",
      "beat.entered",
      "beat.ended",
    ]);
  });
});