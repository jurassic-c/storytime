import type { ReactNode } from "react";

import { actDisplayName, sceneDisplayName } from "../entity-display-name.js";
import type { StoryGraphDocument } from "../story-document-types.js";
import { ActAttributesFields } from "./act-attributes-fields.js";
import { ContainerGroup } from "./container-group.js";
import { EditorContainerShell } from "./editor-container-shell.js";
import { SceneAttributesFields } from "./scene-attributes-fields.js";
import { SceneStructuralFields, SceneStructuralFieldsEmptyState } from "./scene-structural-fields.js";
import { StackedAccordion } from "./stacked-accordion.js";

const STRUCTURE_HELPER = "Acts group scenes on the canvas.";

const ACT_HELPER =
  "Scenes in this act are edited on the canvas. Select a scene for entry beat and beat graph.";

type StoryContainerProps = {
  document: StoryGraphDocument;
  selectedSceneId: string | null;
  selectedActId: string | null;
  onEntryBeatChange: (sceneId: string, beatId: string) => void;
  onEditBeats: (sceneId: string) => void;
  onDocumentChange: (next: StoryGraphDocument) => void;
  onSelectedSceneIdChange?: (sceneId: string) => void;
  onSelectedActIdChange?: (actId: string) => void;
  onSceneDeleted?: (successorSceneId: string) => void;
  onFocusSceneName?: () => void;
  sceneAccordionOpen?: boolean;
  onSceneAccordionOpenChange?: (open: boolean) => void;
  actAccordionOpen?: boolean;
  onActAccordionOpenChange?: (open: boolean) => void;
  attributesAccordionOpen?: boolean;
  onAttributesAccordionOpenChange?: (open: boolean) => void;
  center: ReactNode;
  stackLayout?: boolean;
};

function sceneAccordionSummary(
  document: StoryGraphDocument,
  selectedSceneId: string | null,
): string {
  if (!selectedSceneId) {
    return "Scene";
  }
  const scene = document.scenes.find((item) => item.id === selectedSceneId);
  return scene ? `Scene — ${sceneDisplayName(scene)}` : "Scene";
}

function actAccordionSummary(
  document: StoryGraphDocument,
  selectedActId: string | null,
): string {
  if (!selectedActId) {
    return "Act";
  }
  const act = document.acts.find((item) => item.id === selectedActId);
  return act ? `Act — ${actDisplayName(act)}` : "Act";
}

function attributesAccordionSummary(
  document: StoryGraphDocument,
  selectedSceneId: string | null,
  selectedActId: string | null,
): string {
  if (selectedActId) {
    const act = document.acts.find((item) => item.id === selectedActId);
    return act ? `Attributes — ${actDisplayName(act)}` : "Attributes";
  }
  if (selectedSceneId) {
    const scene = document.scenes.find((item) => item.id === selectedSceneId);
    return scene ? `Attributes — ${sceneDisplayName(scene)}` : "Attributes";
  }
  return "Attributes";
}

export function StoryContainer({
  document,
  selectedSceneId,
  selectedActId,
  onEntryBeatChange,
  onEditBeats,
  onDocumentChange,
  onSelectedSceneIdChange,
  onSelectedActIdChange,
  onSceneDeleted,
  onFocusSceneName,
  sceneAccordionOpen,
  onSceneAccordionOpenChange,
  actAccordionOpen,
  onActAccordionOpenChange,
  attributesAccordionOpen,
  onAttributesAccordionOpenChange,
  center,
  stackLayout = false,
}: StoryContainerProps) {
  const actSelected = selectedActId != null && selectedActId.length > 0;
  const sceneSelected = selectedSceneId != null && selectedSceneId.length > 0;

  const actStructuralPanel = actSelected ? (
    <ContainerGroup title="Act">
      <p className="text-sm text-muted-foreground">{ACT_HELPER}</p>
    </ContainerGroup>
  ) : null;

  const sceneStructuralPanel = sceneSelected ? (
    <SceneStructuralFields
      document={document}
      sceneId={selectedSceneId}
      onEntryBeatChange={onEntryBeatChange}
      onEditBeats={onEditBeats}
      onDocumentChange={onDocumentChange}
      onSceneDeleted={onSceneDeleted}
      onFocusSceneName={onFocusSceneName}
    />
  ) : (
    <SceneStructuralFieldsEmptyState />
  );

  const structuralPanel = actSelected ? (
    actStructuralPanel
  ) : (
    sceneStructuralPanel
  );

  const attributesPanel = actSelected ? (
    <ActAttributesFields
      document={document}
      actId={selectedActId}
      onDocumentChange={onDocumentChange}
      onSelectedActIdChange={onSelectedActIdChange}
      stackLayout={stackLayout}
    />
  ) : sceneSelected ? (
    <SceneAttributesFields
      document={document}
      sceneId={selectedSceneId}
      onDocumentChange={onDocumentChange}
      onSelectedSceneIdChange={onSelectedSceneIdChange}
      stackLayout={stackLayout}
    />
  ) : (
    <ContainerGroup title="Attributes">
      <p className="text-sm text-muted-foreground">
        Select an act or scene to edit Name and ID.
      </p>
    </ContainerGroup>
  );

  const rightPanel = (
    <div className="divide-y">
      {structuralPanel}
      {attributesPanel}
    </div>
  );

  if (stackLayout) {
    const primaryAccordion = actSelected ? (
      <StackedAccordion
        summary={actAccordionSummary(document, selectedActId)}
        open={actAccordionOpen}
        onOpenChange={onActAccordionOpenChange}
      >
        {actStructuralPanel}
      </StackedAccordion>
    ) : (
      <StackedAccordion
        summary={sceneAccordionSummary(document, selectedSceneId)}
        open={sceneAccordionOpen}
        onOpenChange={onSceneAccordionOpenChange}
      >
        {sceneStructuralPanel}
      </StackedAccordion>
    );

    return (
      <div
        className="flex min-h-0 min-w-0 flex-1 flex-col"
        role="region"
        aria-label="Story workspace"
      >
        {center}
        {primaryAccordion}
        <StackedAccordion
          summary={attributesAccordionSummary(
            document,
            selectedSceneId,
            selectedActId,
          )}
          open={attributesAccordionOpen}
          onOpenChange={onAttributesAccordionOpenChange}
        >
          {attributesPanel}
        </StackedAccordion>
      </div>
    );
  }

  return (
    <EditorContainerShell
      mode="story"
      leftComplementaryLabel="Structure"
      rightComplementaryLabel="Selected scene"
      leftWidthVariant="helper-only"
      left={
        <ContainerGroup title="Structure">
          <p className="text-sm text-muted-foreground">{STRUCTURE_HELPER}</p>
        </ContainerGroup>
      }
      center={center}
      right={rightPanel}
    />
  );
}