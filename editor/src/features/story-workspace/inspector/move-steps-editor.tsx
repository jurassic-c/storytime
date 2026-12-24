import type { MoveStep } from "@storytime/schema";
import { readMoveCharacterBody } from "@storytime/schema";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import {
  addMoveCharacterStep,
  moveMoveCharacterStep,
  removeMoveCharacterStep,
  updateMoveCharacterStep,
} from "@/features/story-workspace/story-graph-mutations";

import { beatDisplayName } from "../entity-display-name.js";

const STEP_KIND_LABELS: Record<MoveStep["op"], string> = {
  enterSet: "Enter set",
  leaveSet: "Leave set",
  moveCharacterToLocation: "Move to location",
};

function characterLabel(document: StoryGraphDocument, characterId: string): string {
  const character = document.libraries.characters?.find((item) => item.id === characterId);
  return character?.name ?? character?.title ?? characterId;
}

function setLabel(document: StoryGraphDocument, sceneId: string, setId: string): string {
  const set = document.libraries.sets?.find((item) => item.id === setId);
  const name = set?.name ?? set?.title ?? setId;
  const scene = document.scenes.find((item) => item.id === sceneId);
  if (scene?.activeSetId === setId) {
    return `${name} (default set)`;
  }
  return name;
}

function locationsOnSet(document: StoryGraphDocument, setId: string) {
  return document.libraries.sets?.find((item) => item.id === setId)?.locations ?? [];
}

function defaultSetIdForScene(
  document: StoryGraphDocument,
  sceneId: string,
): string {
  const scene = document.scenes.find((item) => item.id === sceneId);
  if (!scene) {
    return "";
  }
  if (scene.activeSetId && (scene.attachedSetIds ?? []).includes(scene.activeSetId)) {
    return scene.activeSetId;
  }
  return (scene.attachedSetIds ?? [])[0] ?? "";
}

function defaultStep(
  document: StoryGraphDocument,
  sceneId: string,
  op: MoveStep["op"],
): MoveStep {
  const scene = document.scenes.find((item) => item.id === sceneId);
  const setId = defaultSetIdForScene(document, sceneId);
  const characterId = scene?.attachedCharacterIds?.[0] ?? "";
  if (op === "moveCharacterToLocation") {
    const locationId = locationsOnSet(document, setId)[0]?.id ?? "";
    return { op, characterId, setId, locationId };
  }
  return { op, characterId, setId };
}

type MoveStepsEditorProps = {
  document: StoryGraphDocument;
  beatId: string;
  onDocumentChange: (next: StoryGraphDocument) => void;
};

export function MoveStepsEditor({
  document,
  beatId,
  onDocumentChange,
}: MoveStepsEditorProps) {
  const beat = document.beats.find((item) => item.id === beatId);
  if (!beat || beat.kind !== "moveCharacter") {
    return null;
  }
  const scene = document.scenes.find((item) => item.id === beat.sceneId);
  const attachedSetIds = scene?.attachedSetIds ?? [];
  const characters = document.libraries.characters ?? [];
  const { steps } = readMoveCharacterBody(beat);

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Steps run in order. Each step emits stage events only when state actually changes.
        Enter set on the scene default set may also emit Character entered set.
      </p>
      <ol className="space-y-3" aria-label="Move steps">
        {steps.map((step, index) => {
          const setOptions =
            step.op === "moveCharacterToLocation" ||
            step.op === "enterSet" ||
            step.op === "leaveSet"
              ? attachedSetIds
              : attachedSetIds;
          const locationOptions = locationsOnSet(document, step.setId);
          return (
            <li
              key={`${beatId}-step-${index}`}
              className="space-y-3 rounded-md border p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium">
                  Step {index + 1} — {STEP_KIND_LABELS[step.op]}
                </span>
                <p className="flex flex-wrap gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="min-h-11 min-w-11 px-2"
                    aria-label="Move step up"
                    disabled={index === 0}
                    onClick={() =>
                      onDocumentChange(moveMoveCharacterStep(document, beatId, index, "up"))
                    }
                  >
                    ↑
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="min-h-11 min-w-11 px-2"
                    aria-label="Move step down"
                    disabled={index === steps.length - 1}
                    onClick={() =>
                      onDocumentChange(
                        moveMoveCharacterStep(document, beatId, index, "down"),
                      )
                    }
                  >
                    ↓
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="min-h-11"
                    onClick={() =>
                      onDocumentChange(removeMoveCharacterStep(document, beatId, index))
                    }
                  >
                    Remove
                  </Button>
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor={`move-step-char-${index}`}>Character</Label>
                  <select
                    id={`move-step-char-${index}`}
                    aria-label="Character"
                    className="flex min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={step.characterId}
                    onChange={(event) =>
                      onDocumentChange(
                        updateMoveCharacterStep(document, beatId, index, {
                          ...step,
                          characterId: event.target.value,
                        }),
                      )
                    }
                  >
                    <option value="">Select character</option>
                    {characters.map((character) => (
                      <option key={character.id} value={character.id}>
                        {characterLabel(document, character.id)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`move-step-set-${index}`}>Set</Label>
                  <select
                    id={`move-step-set-${index}`}
                    aria-label="Set"
                    className="flex min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={step.setId}
                    onChange={(event) => {
                      const setId = event.target.value;
                      const next: MoveStep =
                        step.op === "moveCharacterToLocation"
                          ? {
                              ...step,
                              setId,
                              locationId:
                                locationsOnSet(document, setId)[0]?.id ?? "",
                            }
                          : { ...step, setId };
                      onDocumentChange(
                        updateMoveCharacterStep(document, beatId, index, next),
                      );
                    }}
                  >
                    <option value="">Select set</option>
                    {setOptions.map((setId) => (
                      <option key={setId} value={setId}>
                        {setLabel(document, beat.sceneId, setId)}
                      </option>
                    ))}
                  </select>
                </div>
                {step.op === "moveCharacterToLocation" ? (
                  <div className="space-y-1 sm:col-span-2">
                    <Label htmlFor={`move-step-location-${index}`}>Location</Label>
                    <select
                      id={`move-step-location-${index}`}
                      aria-label="Location"
                      className="flex min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                      value={step.locationId}
                      onChange={(event) =>
                        onDocumentChange(
                          updateMoveCharacterStep(document, beatId, index, {
                            ...step,
                            locationId: event.target.value,
                          }),
                        )
                      }
                    >
                      <option value="">Select location</option>
                      {locationOptions.map((location) => (
                        <option key={location.id} value={location.id}>
                          {location.name ?? location.title ?? location.id}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="min-h-11"
          onClick={() =>
            onDocumentChange(
              addMoveCharacterStep(
                document,
                beatId,
                defaultStep(document, beat.sceneId, "enterSet"),
              ),
            )
          }
        >
          Add step — Enter set
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="min-h-11"
          onClick={() =>
            onDocumentChange(
              addMoveCharacterStep(
                document,
                beatId,
                defaultStep(document, beat.sceneId, "moveCharacterToLocation"),
              ),
            )
          }
        >
          Add step — Move to location
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="min-h-11"
          onClick={() =>
            onDocumentChange(
              addMoveCharacterStep(
                document,
                beatId,
                defaultStep(document, beat.sceneId, "leaveSet"),
              ),
            )
          }
        >
          Add step — Leave set
        </Button>
      </div>
      <p className="sr-only">{beatDisplayName(beat)}</p>
    </div>
  );
}