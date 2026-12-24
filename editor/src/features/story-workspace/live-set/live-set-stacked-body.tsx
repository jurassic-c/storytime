import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import { BeatDeleteControl } from "@/features/story-workspace/beat-delete-control";
import { BeatEditorHeader } from "@/features/story-workspace/containers/beat-editor-header";
import { ContainerGroup } from "@/features/story-workspace/containers/container-group";
import { SceneCharactersPanel } from "@/features/story-workspace/containers/scene-characters-panel";
import { StackedAccordion } from "@/features/story-workspace/containers/stacked-accordion";
import type { ValidationIssueView } from "@/features/story-workspace/validation-drawer";
import type { ValidationBeatEditorFocusState } from "@/features/story-workspace/validation-issue-focus";
import { charactersAccordionSummary } from "@/features/story-workspace/containers/scene-characters-panel";
import { BeatAttributesFields } from "@/features/story-workspace/containers/beat-attributes-fields";

import { BeatWhenEnteredSection } from "../story-effects/beat-when-entered-section.js";
import { LiveSetHearableCatalogPanel } from "./event-catalog-panel.js";
import { ListenerSequenceList } from "./listener-sequence-list.js";
import { LIVE_SET_EMITTED_EVENTS } from "./scene-hearable-events.js";
import { LiveSetGraphPane, LiveSetInspectorPane } from "./live-set-region-panes.js";
import { useLiveSetEditorRegions } from "./use-live-set-editor-regions.js";

type LiveSetStackedBodyProps = {
  document: StoryGraphDocument;
  beat: StoryGraphDocument["beats"][number];
  storyId?: string;
  onDocumentChange: (next: StoryGraphDocument) => void;
  onBeatDeleted?: (successorBeatId: string) => void;
  onBeatIdChange?: (beatId: string) => void;
  validationErrors?: ValidationIssueView[];
  validationWarnings?: ValidationIssueView[];
  validationBeatEditorFocus?: ValidationBeatEditorFocusState | null;
};

export function LiveSetStackedBody({
  document,
  beat,
  storyId,
  onDocumentChange,
  onBeatDeleted,
  onBeatIdChange,
  validationErrors = [],
  validationWarnings = [],
  validationBeatEditorFocus = null,
}: LiveSetStackedBodyProps) {
  const regions = useLiveSetEditorRegions({
    document,
    beatId: beat.id,
    onDocumentChange,
    validationBeatEditorFocus,
  });
  const { activeRegion, followSelectedListenerId, selectFollowListener } = regions;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="space-y-4 p-4">
        <BeatEditorHeader beat={beat} />
        <BeatDeleteControl
          document={document}
          beatId={beat.id}
          onDocumentChange={onDocumentChange}
          onDeleted={onBeatDeleted}
        />
        <LiveSetGraphPane regions={regions} footnoteVariant="stacked" />
        <LiveSetInspectorPane
          regions={regions}
          document={document}
          beatId={beat.id}
          storyId={storyId}
          validationErrors={validationErrors}
          onDocumentChange={onDocumentChange}
        />
      </div>
      <StackedAccordion summary={charactersAccordionSummary(document, beat.sceneId)}>
        <SceneCharactersPanel
          document={document}
          sceneId={beat.sceneId}
          storyId={storyId}
          beatId={beat.id}
          surface="beat-editor"
          onDocumentChange={onDocumentChange}
          validationWarnings={validationWarnings}
        />
      </StackedAccordion>
      <StackedAccordion summary="Beat listeners">
        <div className="p-4">{regions.beatListenersLeft}</div>
      </StackedAccordion>
      <StackedAccordion summary="Follow-path listeners">
        <div className="space-y-3 p-4">
          <p className="text-xs text-muted-foreground">
            Scene-wide apply belongs in <strong>Scene rules</strong> on the scene graph.
          </p>
          <ListenerSequenceList
            host="liveSet"
            document={document}
            beatId={beat.id}
            selectedListenerId={
              activeRegion === "followPathListeners" ? followSelectedListenerId : null
            }
            onSelectListener={selectFollowListener}
            onDocumentChange={onDocumentChange}
          />
        </div>
      </StackedAccordion>
      <StackedAccordion summary="When entered">
        <div className="p-4">
          <BeatWhenEnteredSection
            key={beat.id}
            document={document}
            beatId={beat.id}
            onDocumentChange={onDocumentChange}
            variant="liveSet"
          />
        </div>
      </StackedAccordion>
      <StackedAccordion summary="Hearable in this scene">
        <LiveSetHearableCatalogPanel
          host="liveSet"
          document={document}
          liveSetBeatId={beat.id}
          onDocumentChange={onDocumentChange}
          onListenerAdded={selectFollowListener}
        />
      </StackedAccordion>
      <StackedAccordion summary="Emitted by this beat">
        <ContainerGroup title="Emitted by this beat">
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {LIVE_SET_EMITTED_EVENTS.map((entry) => (
              <li key={entry.code}>
                {entry.label} <code className="text-xs">{entry.code}</code>
              </li>
            ))}
          </ul>
        </ContainerGroup>
      </StackedAccordion>
      <StackedAccordion summary="Attributes">
        <BeatAttributesFields
          document={document}
          beatId={beat.id}
          onDocumentChange={onDocumentChange}
          onBeatIdChange={onBeatIdChange}
          stackLayout
        />
      </StackedAccordion>
    </div>
  );
}