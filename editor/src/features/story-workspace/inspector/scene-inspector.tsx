import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

import type { StoryGraphDocument } from "../story-document-types.js";
import {
  beatsForScene,
  getStoryEntrySceneId,
} from "../story-graph-mutations.js";

type SceneInspectorProps = {
  document: StoryGraphDocument;
  sceneId: string;
  storyId: string;
  onSceneTitleChange: (sceneId: string, title: string) => void;
  onEntryBeatChange: (sceneId: string, beatId: string) => void;
  onEditBeats: (sceneId: string) => void;
};

export function SceneInspector({
  document,
  sceneId,
  storyId,
  onSceneTitleChange,
  onEntryBeatChange,
  onEditBeats,
}: SceneInspectorProps) {
  const scene = document.scenes.find((item) => item.id === sceneId);
  if (!scene) {
    return (
      <aside className="hidden w-72 shrink-0 border-l p-4 lg:block" aria-label="Inspector">
        <p className="text-sm text-muted-foreground">Select a scene on the canvas.</p>
      </aside>
    );
  }

  const beats = beatsForScene(document, sceneId);
  const isStoryEntry = sceneId === getStoryEntrySceneId(document);

  return (
    <aside
      className="hidden w-72 shrink-0 border-l p-4 lg:block"
      aria-label="Inspector"
    >
      <h2 className="text-base font-semibold">{scene.title}</h2>
      <p className="mb-4 text-xs text-muted-foreground">
        Scene · {sceneId}
      </p>
      <div className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="scene-display-title">Display title</Label>
          <input
            id="scene-display-title"
            type="text"
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={scene.title}
            onChange={(event) => onSceneTitleChange(sceneId, event.target.value)}
          />
        </div>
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
                {beat.title?.trim().length ? beat.title : beat.id}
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
        >
          Edit beats
        </Button>
        <p className="text-xs text-muted-foreground">
          Opens the scene beat graph for {storyId}.
        </p>
      </div>
    </aside>
  );
}