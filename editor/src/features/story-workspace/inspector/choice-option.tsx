import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

import type { StoryGraphDocument } from "../story-document-types.js";
import {
  beatsForScene,
  goesToEntryTargets,
  outgoingBeatPaths,
} from "../story-graph-mutations.js";

function choicePromptFromBeat(beat: StoryGraphDocument["beats"][number]): string {
  if (beat.body && typeof beat.body === "object" && beat.body !== null) {
    const text = (beat.body as { text?: unknown }).text;
    return typeof text === "string" ? text : "";
  }
  return "";
}

type ChoiceOptionInspectorProps = {
  document: StoryGraphDocument;
  beatId: string;
  onChoicePromptChange: (beatId: string, text: string) => void;
  onPathLabelChange: (pathId: string, label: string) => void;
  onPathTargetChange: (pathId: string, toBeatId: string) => void;
  onAddOption: (beatId: string) => void;
  onEditPathConnection?: (pathId: string) => void;
};

export function ChoiceOptionInspector({
  document,
  beatId,
  onChoicePromptChange,
  onPathLabelChange,
  onPathTargetChange,
  onAddOption,
  onEditPathConnection,
}: ChoiceOptionInspectorProps) {
  const beat = document.beats.find((item) => item.id === beatId);
  if (!beat || beat.kind !== "choice") {
    return null;
  }

  const inSceneTargets = beatsForScene(document, beat.sceneId).filter(
    (item) => item.id !== beatId,
  );
  const crossSceneEntryTargets = goesToEntryTargets(document, beatId);
  const options = outgoingBeatPaths(document, beatId);

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="choice-prompt">Choice prompt</Label>
        <textarea
          id="choice-prompt"
          className="min-h-[7rem] w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          value={choicePromptFromBeat(beat)}
          onChange={(event) => onChoicePromptChange(beatId, event.target.value)}
        />
        <p className="text-xs text-muted-foreground">
          Shown above option buttons in the Story Player. Optional.
        </p>
      </div>
      <p className="text-sm font-medium">Choice options</p>
      {options.map((path) => (
        <div key={path.id} className="space-y-2 rounded-md border p-2">
          <Label htmlFor={`option-label-${path.id}`}>Option label</Label>
          <input
            id={`option-label-${path.id}`}
            type="text"
            aria-label="Option label"
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={path.label ?? ""}
            onChange={(event) => onPathLabelChange(path.id, event.target.value)}
          />
          <Label htmlFor={`option-target-${path.id}`}>Goes to</Label>
          <select
            id={`option-target-${path.id}`}
            aria-label="Goes to"
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={path.toBeatId ?? ""}
            onChange={(event) => onPathTargetChange(path.id, event.target.value)}
          >
            <option value="" disabled>
              Select a destination
            </option>
            {inSceneTargets.length > 0 ? (
              <optgroup label="In this scene">
                {inSceneTargets.map((target) => (
                  <option key={target.id} value={target.id}>
                    {target.title?.trim().length ? target.title : target.id}
                  </option>
                ))}
              </optgroup>
            ) : null}
            {crossSceneEntryTargets.length > 0 ? (
              <optgroup label="Other scenes">
                {crossSceneEntryTargets.map((target) => (
                  <option key={target.beatId} value={target.beatId}>
                    {target.label}
                  </option>
                ))}
              </optgroup>
            ) : null}
          </select>
          <p className="text-xs text-muted-foreground">
            Branch options should land on another scene&apos;s designated entry beat.
          </p>
          {onEditPathConnection ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="min-h-11 w-full"
              onClick={() => onEditPathConnection(path.id)}
            >
              Path settings
            </Button>
          ) : null}
        </div>
      ))}
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="min-h-11"
        onClick={() => onAddOption(beatId)}
      >
        Add option
      </Button>
    </div>
  );
}