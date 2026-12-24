import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

import type { StoryGraphDocument } from "../story-document-types.js";
import {
  beatsForScene,
  getStoryEntrySceneId,
} from "../story-graph-mutations.js";
import { SceneDeleteControl } from "../scene-delete-control.js";
import { ContainerGroup } from "./container-group.js";

const EDIT_BEATS_HELP = "Opens the scene beat graph for this scene.";

type SceneStructuralFieldsProps = {
  document: StoryGraphDocument;
  sceneId: string;
  onEntryBeatChange: (sceneId: string, beatId: string) => void;
  onEditBeats: (sceneId: string) => void;
  onDocumentChange: (next: StoryGraphDocument) => void;
  onSceneDeleted?: (successorSceneId: string) => void;
  onFocusSceneName?: () => void;
};

export function SceneStructuralFieldsEmptyState() {
  return (
    <ContainerGroup title="Scene">
      <p className="text-sm text-muted-foreground">
        Select a scene on the canvas or in the outline.
      </p>
    </ContainerGroup>
  );
}

export function SceneStructuralFields({
  document,
  sceneId,
  onEntryBeatChange,
  onEditBeats,
  onDocumentChange,
  onSceneDeleted,
  onFocusSceneName,
}: SceneStructuralFieldsProps) {
  const scene = document.scenes.find((item) => item.id === sceneId);
  if (!scene) {
    return null;
  }

  const beats = beatsForScene(document, sceneId);
  const isStoryEntry = sceneId === getStoryEntrySceneId(document);

  return (
    <ContainerGroup title="Scene">
      <p className="text-sm text-muted-foreground">
        Structure for the selected scene. Edit identity in Attributes.
      </p>
      <div className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="scene-entry-beat">Entry beat</Label>
          <select
            id="scene-entry-beat"
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={scene.entryBeatId}
            onChange={(event) => onEntryBeatChange(sceneId, event.target.value)}
          >
            {beats.map((beat) => (
              <option key={beat.id} value={beat.id}>
                {beat.name?.trim().length
                  ? beat.name
                  : beat.title?.trim().length
                    ? beat.title
                    : beat.id}
              </option>
            ))}
          </select>
        </div>
        {isStoryEntry ? (
          <p className="text-xs text-primary">Scene entry — story opening scene</p>
        ) : null}
        <Button
          type="button"
          size="sm"
          className="min-h-11"
          onClick={() => onEditBeats(sceneId)}
          aria-description={EDIT_BEATS_HELP}
        >
          Edit beats
        </Button>
        <p className="text-xs text-muted-foreground">{EDIT_BEATS_HELP}</p>
        <SceneDeleteControl
          document={document}
          sceneId={sceneId}
          onDocumentChange={onDocumentChange}
          onSceneDeleted={onSceneDeleted}
          onFocusDisplayTitle={onFocusSceneName}
        />
      </div>
    </ContainerGroup>
  );
}