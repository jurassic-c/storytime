import type { MoveStep } from "@storytime/schema";

export type MoveStepExecutor = {
  enterSet: (characterId: string, setId: string) => void;
  leaveSet: (characterId: string, setId: string) => void;
  moveCharacterToLocation: (
    characterId: string,
    setId: string,
    locationId: string,
  ) => void;
};

export function runMoveCharacterSteps(
  steps: MoveStep[],
  executor: MoveStepExecutor,
): void {
  for (const step of steps) {
    if (step.op === "enterSet") {
      executor.enterSet(step.characterId, step.setId);
    } else if (step.op === "leaveSet") {
      executor.leaveSet(step.characterId, step.setId);
    } else {
      executor.moveCharacterToLocation(step.characterId, step.setId, step.locationId);
    }
  }
}