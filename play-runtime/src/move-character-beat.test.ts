import { describe, expect, it, vi } from "vitest";

import { runMoveCharacterSteps } from "./move-character-beat.js";

describe("runMoveCharacterSteps", () => {
  it("runs enter, leave, and move in order with idempotent executor calls", () => {
    const enterSet = vi.fn();
    const leaveSet = vi.fn();
    const moveCharacterToLocation = vi.fn();

    runMoveCharacterSteps(
      [
        { op: "enterSet", characterId: "bob", setId: "lobby" },
        { op: "moveCharacterToLocation", characterId: "bob", setId: "lobby", locationId: "stool" },
        { op: "leaveSet", characterId: "bob", setId: "lobby" },
        { op: "enterSet", characterId: "bob", setId: "lobby" },
      ],
      { enterSet, leaveSet, moveCharacterToLocation },
    );

    expect(enterSet.mock.calls).toEqual([
      ["bob", "lobby"],
      ["bob", "lobby"],
    ]);
    expect(moveCharacterToLocation).toHaveBeenCalledWith("bob", "lobby", "stool");
    expect(leaveSet).toHaveBeenCalledWith("bob", "lobby");
  });

  it("does not call executor when steps array is empty", () => {
    const enterSet = vi.fn();
    const leaveSet = vi.fn();
    const moveCharacterToLocation = vi.fn();
    runMoveCharacterSteps([], { enterSet, leaveSet, moveCharacterToLocation });
    expect(enterSet).not.toHaveBeenCalled();
    expect(leaveSet).not.toHaveBeenCalled();
    expect(moveCharacterToLocation).not.toHaveBeenCalled();
  });
});