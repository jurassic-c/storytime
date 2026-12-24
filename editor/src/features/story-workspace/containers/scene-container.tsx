import { useState, type ReactNode, type RefObject } from "react";

import { beatDisplayName, sceneDisplayName } from "../entity-display-name.js";
import type { StoryGraphDocument } from "../story-document-types.js";
import { EditorContainerShell } from "./editor-container-shell.js";
import { SceneAttributesFields } from "./scene-attributes-fields.js";
import {
  SceneCharactersPanel,
  charactersAccordionSummary,
} from "./scene-characters-panel.js";
import { SceneSetsPanel, setsAccordionSummary } from "./scene-sets-panel.js";
import {
  SceneBeatGraphHelper,
  SceneBeatSummary,
  SceneBeatSummaryEmptyState,
} from "./scene-beat-summary.js";
import { StackedAccordion } from "./stacked-accordion.js";
import type { ValidationIssueView } from "../validation-drawer.js";
import type { PlayStartValidationFocus } from "../validation-issue-focus.js";
import { SceneRulesTeaser } from "../scene-rules/scene-rules-teaser.js";

type SceneContainerProps = {
  document: StoryGraphDocument;
  sceneId: string;
  storyId?: string;
  selectedBeatId: string | null;
  onDocumentChange: (next: StoryGraphDocument) => void;
  onSelectedSceneIdChange?: (sceneId: string) => void;
  onBeatDeleted?: (successorBeatId: string) => void;
  onFocusHighlightedBeat?: () => void;
  highlightedBeatHeadingRef?: RefObject<HTMLHeadingElement | null>;
  highlightedBeatAccordionOpen?: boolean;
  onHighlightedBeatAccordionOpenChange?: (open: boolean) => void;
  attributesAccordionOpen?: boolean;
  onAttributesAccordionOpenChange?: (open: boolean) => void;
  setsAccordionOpen?: boolean;
  onSetsAccordionOpenChange?: (open: boolean) => void;
  charactersAccordionOpen?: boolean;
  onCharactersAccordionOpenChange?: (open: boolean) => void;
  validationWarnings?: ValidationIssueView[];
  validationFocusPlayStart?: PlayStartValidationFocus | null;
  center: ReactNode;
  stackLayout?: boolean;
};

function highlightedBeatAccordionSummary(
  document: StoryGraphDocument,
  selectedBeatId: string | null,
): string {
  if (!selectedBeatId) {
    return "Highlighted beat";
  }
  const beat = document.beats.find((item) => item.id === selectedBeatId);
  if (!beat) {
    return "Highlighted beat";
  }
  return `Highlighted beat — ${beatDisplayName(beat)}`;
}

function attributesAccordionSummary(
  document: StoryGraphDocument,
  sceneId: string,
): string {
  const scene = document.scenes.find((item) => item.id === sceneId);
  return scene ? `Attributes — ${sceneDisplayName(scene)}` : "Attributes";
}

export function SceneContainer({
  document,
  sceneId,
  storyId,
  selectedBeatId,
  onDocumentChange,
  onSelectedSceneIdChange,
  onBeatDeleted,
  onFocusHighlightedBeat,
  highlightedBeatHeadingRef,
  highlightedBeatAccordionOpen,
  onHighlightedBeatAccordionOpenChange,
  attributesAccordionOpen,
  onAttributesAccordionOpenChange,
  setsAccordionOpen,
  onSetsAccordionOpenChange,
  charactersAccordionOpen,
  onCharactersAccordionOpenChange,
  validationWarnings = [],
  validationFocusPlayStart = null,
  center,
  stackLayout = false,
}: SceneContainerProps) {
  const [placementEmphasisActiveSetId, setPlacementEmphasisActiveSetId] = useState<
    string | null
  >(null);

  const rightPanel =
    selectedBeatId ? (
      <SceneBeatSummary
        document={document}
        beatId={selectedBeatId}
        onDocumentChange={onDocumentChange}
        onBeatDeleted={onBeatDeleted}
        onFocusHighlightedBeat={onFocusHighlightedBeat}
        highlightedBeatHeadingRef={highlightedBeatHeadingRef}
      />
    ) : (
      <SceneBeatSummaryEmptyState />
    );

  const attributesPanel = (
    <SceneAttributesFields
      document={document}
      sceneId={sceneId}
      onDocumentChange={onDocumentChange}
      onSelectedSceneIdChange={onSelectedSceneIdChange}
      stackLayout={stackLayout}
    />
  );

  const setsPanel = (
    <SceneSetsPanel
      document={document}
      sceneId={sceneId}
      storyId={storyId}
      onDocumentChange={onDocumentChange}
      onAuthoredActiveSetChanged={setPlacementEmphasisActiveSetId}
    />
  );

  const charactersPanel = (
    <SceneCharactersPanel
      document={document}
      sceneId={sceneId}
      storyId={storyId}
      onDocumentChange={onDocumentChange}
      placementEmphasisActiveSetId={placementEmphasisActiveSetId}
      onDismissPlacementEmphasis={() => setPlacementEmphasisActiveSetId(null)}
      validationWarnings={validationWarnings}
      validationFocusPlayStart={validationFocusPlayStart}
    />
  );

  const sceneRulesPanel =
    storyId != null ? (
      <SceneRulesTeaser document={document} sceneId={sceneId} storyId={storyId} />
    ) : null;

  const leftPanel = (
    <div className="divide-y">
      <SceneBeatGraphHelper />
      {sceneRulesPanel}
      {attributesPanel}
      {setsPanel}
      {charactersPanel}
    </div>
  );

  if (stackLayout) {
    return (
      <div
        className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto"
        role="region"
        aria-label="Scene workspace"
      >
        <div className="flex h-[min(26rem,60dvh)] min-h-56 shrink-0 flex-col">{center}</div>
        {storyId != null ? (
          <StackedAccordion summary="Scene rules" open={false}>
            <SceneRulesTeaser document={document} sceneId={sceneId} storyId={storyId} />
          </StackedAccordion>
        ) : null}
        <StackedAccordion
          summary={attributesAccordionSummary(document, sceneId)}
          open={attributesAccordionOpen}
          onOpenChange={onAttributesAccordionOpenChange}
        >
          {attributesPanel}
        </StackedAccordion>
        <StackedAccordion
          summary={setsAccordionSummary(document, sceneId)}
          open={setsAccordionOpen}
          onOpenChange={onSetsAccordionOpenChange}
        >
          {setsPanel}
        </StackedAccordion>
        <StackedAccordion
          summary={charactersAccordionSummary(document, sceneId)}
          open={charactersAccordionOpen}
          onOpenChange={onCharactersAccordionOpenChange}
        >
          {charactersPanel}
        </StackedAccordion>
        {selectedBeatId ? (
          <StackedAccordion
            summary={highlightedBeatAccordionSummary(document, selectedBeatId)}
            open={highlightedBeatAccordionOpen}
            onOpenChange={onHighlightedBeatAccordionOpenChange}
          >
            {rightPanel}
          </StackedAccordion>
        ) : null}
      </div>
    );
  }

  return (
    <EditorContainerShell
      mode="scene"
      leftComplementaryLabel="Beat graph"
      rightComplementaryLabel="Highlighted beat"
      leftWidthVariant="fields"
      left={leftPanel}
      center={center}
      right={rightPanel}
    />
  );
}