import { readSceneRules } from "@storytime/schema";
import { useEffect, useMemo } from "react";

import { sceneDisplayName } from "@/features/story-workspace/entity-display-name";
import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import { ContainerGroup } from "@/features/story-workspace/containers/container-group";
import { EditorContainerShell } from "@/features/story-workspace/containers/editor-container-shell";
import { LiveSetListenerCanvas } from "@/features/story-workspace/live-set/live-set-listener-canvas.js";
import { useLiveSetListenerSelection } from "@/features/story-workspace/live-set/use-live-set-listener-selection.js";

import { LiveSetHearableCatalogPanel } from "@/features/story-workspace/live-set/event-catalog-panel.js";
import { ListenerSequenceList } from "@/features/story-workspace/live-set/listener-sequence-list.js";

import { SceneRulesListenerInspector } from "./scene-rules-listener-inspector.js";

type SceneRulesShellProps = {
  document: StoryGraphDocument;
  sceneId: string;
  onDocumentChange: (next: StoryGraphDocument) => void;
  validationFocusListenerId?: string | null;
};

export function SceneRulesShell({
  document,
  sceneId,
  onDocumentChange,
  validationFocusListenerId = null,
}: SceneRulesShellProps) {
  const scene = document.scenes.find((item) => item.id === sceneId);
  const listeners = useMemo(
    () => (scene ? readSceneRules(scene) : []),
    [scene],
  );
  const { selectedListenerId, setSelectedListenerId, graphLoading, selectedListener } =
    useLiveSetListenerSelection(listeners);

  useEffect(() => {
    if (validationFocusListenerId) {
      setSelectedListenerId(validationFocusListenerId);
    }
  }, [validationFocusListenerId, setSelectedListenerId]);

  useEffect(() => {
    // A validation focus on first mount must win over the default first-listener pick.
    if (listeners.length > 0 && !selectedListenerId && !validationFocusListenerId) {
      setSelectedListenerId(listeners[0]!.id);
    }
  }, [listeners, selectedListenerId, setSelectedListenerId, validationFocusListenerId]);

  if (!scene) {
    return null;
  }

  return (
    <EditorContainerShell
      mode="beat"
      exposeRegionLandmark={false}
      leftComplementaryLabel="Scene rules"
      rightComplementaryLabel="Hearable events"
      leftWidthVariant="fields"
      rightWidthVariant="reactions"
      left={
        <div className="p-4">
          <ContainerGroup title="Scene rules">
            <ListenerSequenceList
              host="sceneRules"
              document={document}
              sceneId={sceneId}
              selectedListenerId={selectedListenerId}
              onSelectListener={setSelectedListenerId}
              onDocumentChange={onDocumentChange}
            />
          </ContainerGroup>
        </div>
      }
      center={
        <div className="space-y-4 p-4">
          <SceneRulesHeading scene={scene} />
          <LiveSetListenerCanvas
            loading={graphLoading}
            hasListeners={listeners.length > 0}
          />
          <p className="text-xs text-muted-foreground">
            <strong>Scene rules</strong> never follow a path — use a <strong>Live Set</strong> for
            hub branching.
          </p>
          {selectedListener ? (
            <SceneRulesListenerInspector
              document={document}
              sceneId={sceneId}
              listener={selectedListener}
              onDocumentChange={onDocumentChange}
            />
          ) : null}
        </div>
      }
      right={
        <div className="p-4">
          <ContainerGroup title="Hearable in this scene">
            <LiveSetHearableCatalogPanel
              host="sceneRules"
              document={document}
              sceneId={sceneId}
              onDocumentChange={onDocumentChange}
              onListenerAdded={setSelectedListenerId}
            />
          </ContainerGroup>
        </div>
      }
    />
  );
}

function SceneRulesHeading({ scene }: { scene: StoryGraphDocument["scenes"][number] }) {
  return (
    <div>
      <h2 className="text-lg font-semibold">Scene rules</h2>
      <p className="text-sm text-muted-foreground">
        {sceneDisplayName(scene)} · <span className="font-mono text-xs">{scene.id}</span>
      </p>
    </div>
  );
}