import { describe, expect, it } from "vitest";

import { createTestMinimalStoryDocument } from "./story-document-types.js";
import {
  addBeat,
  readTimerBeatDurationSeconds,
  setTimerBeatDurationSeconds,
} from "./story-graph-mutations.js";

describe("timer beat mutations", () => {
  it("adds timer beats with durationMs 0", () => {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    const document = addBeat(base, sceneId, "timer", { beatId: "timer_1" });
    const beat = document.beats.find((item) => item.id === "timer_1");
    expect(beat?.kind).toBe("timer");
    expect(beat?.body).toEqual({ durationMs: 0 });
  });

  it("persists duration in milliseconds from seconds", () => {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    let document = addBeat(base, sceneId, "timer", {
      beatId: "timer_1",
    });
    document = setTimerBeatDurationSeconds(document, "timer_1", 3);
    expect(readTimerBeatDurationSeconds(document, "timer_1")).toBe(3);
    const beat = document.beats.find((item) => item.id === "timer_1");
    expect((beat?.body as { durationMs: number }).durationMs).toBe(3000);
  });

  it("clears duration when seconds are not finite", () => {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    let document = addBeat(base, sceneId, "timer", {
      beatId: "timer_1",
    });
    document = setTimerBeatDurationSeconds(document, "timer_1", Number.NaN);
    expect(readTimerBeatDurationSeconds(document, "timer_1")).toBeNull();
    const beat = document.beats.find((item) => item.id === "timer_1");
    expect(beat?.body).toEqual({});
  });
});