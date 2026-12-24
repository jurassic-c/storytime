import { describe, expect, it } from "vitest";

import { BeatActiveWindow } from "./live-set-dispatch-queue.js";

describe("BeatActiveWindow", () => {
  it("opens on beat.entered and closes on matching beat.ended after dispatch", () => {
    const window = new BeatActiveWindow();
    window.beforeDispatch("beat.entered", { beatId: "move_1" });
    expect(window.activeBeatId).toBe("move_1");
    window.afterDispatch("beat.ended", { beatId: "move_1" });
    expect(window.activeBeatId).toBeNull();
  });

  it("does not open on scene.start", () => {
    const window = new BeatActiveWindow();
    window.beforeDispatch("scene.start");
    expect(window.activeBeatId).toBeNull();
  });

  it("replaces window when beat.entered targets another beat", () => {
    const window = new BeatActiveWindow();
    window.beforeDispatch("beat.entered", { beatId: "a" });
    window.beforeDispatch("beat.entered", { beatId: "b" });
    expect(window.activeBeatId).toBe("b");
  });
});