import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import { BeatAttributesFields } from "@/features/story-workspace/containers/beat-attributes-fields";
import { BeatEditorHeader } from "@/features/story-workspace/containers/beat-editor-header";
import { ContainerGroup } from "@/features/story-workspace/containers/container-group";
import { EditorContainerShell } from "@/features/story-workspace/containers/editor-container-shell";
import { SceneCharactersPanel } from "@/features/story-workspace/containers/scene-characters-panel";
import { BeatDeleteControl } from "@/features/story-workspace/beat-delete-control";
import type { ValidationIssueView } from "@/features/story-workspace/validation-drawer";
import type { ValidationBeatEditorFocusState } from "@/features/story-workspace/validation-issue-focus";

import { BeatWhenEnteredSection } from "../story-effects/beat-when-entered-section.js";
import { LiveSetHearableCatalogPanel } from "./event-catalog-panel.js";
import { ListenerSequenceList } from "./listener-sequence-list.js";
import { LiveSetGraphPane, LiveSetInspectorPane } from "./live-set-region-panes.js";
import { LIVE_SET_EMITTED_EVENTS } from "./scene-hearable-events.js";
import { useLiveSetEditorRegions } from "./use-live-set-editor-regions.js";

type LiveSetBeatShellProps = {
  document: StoryGraphDocument;
  beatId: string;
  storyId?: string;
  onDocumentChange: (next: StoryGraphDocument) => void;
  onBeatDeleted?: (successorBeatId: string) => void;
  onBeatIdChange?: (beatId: string) => void;
  validationErrors?: ValidationIssueView[];
  validationWarnings?: ValidationIssueView[];
  validationBeatEditorFocus?: ValidationBeatEditorFocusState | null;
  /** Test / Storybook override; otherwise derived while the listener graph hydrates. */
  graphLoading?: boolean;
};

export function LiveSetBeatShell({
  document,
  beatId,
  storyId,
  onDocumentChange,
  onBeatDeleted,
  onBeatIdChange,
  validationErrors = [],
  validationWarnings = [],
  validationBeatEditorFocus = null,
  graphLoading: graphLoadingOverride,
}: LiveSetBeatShellProps) {
  const beat = document.beats.find((item) => item.id === beatId);
  const regions = useLiveSetEditorRegions({
    document,
    beatId,
    onDocumentChange,
    validationBeatEditorFocus,
    graphLoadingOverride,
  });
  const { activeRegion, followSelectedListenerId, selectFollowListener } = regions;

  if (!beat || beat.kind !== "liveSet") {
    return null;
  }

  return (
    <EditorContainerShell
      mode="beat"
      exposeRegionLandmark={false}
      leftComplementaryLabel="Characters and listeners"
      rightComplementaryLabel="Attributes and events"
      leftWidthVariant="fields"
      rightWidthVariant="reactions"
      left={
        <div className="flex flex-col gap-6 p-4">
          <SceneCharactersPanel
            document={document}
            sceneId={beat.sceneId}
            storyId={storyId}
            beatId={beat.id}
            surface="beat-editor"
            onDocumentChange={onDocumentChange}
            validationWarnings={validationWarnings}
          />
          {regions.beatListenersLeft}
          <ContainerGroup title="Follow-path listeners">
            <p className="mb-3 text-xs text-muted-foreground">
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
          </ContainerGroup>
        </div>
      }
      center={
        <div className="space-y-4 p-4">
          <BeatEditorHeader beat={beat} />
          <BeatDeleteControl
            document={document}
            beatId={beat.id}
            onDocumentChange={onDocumentChange}
            onDeleted={onBeatDeleted}
          />
          <LiveSetGraphPane regions={regions} />
          <BeatWhenEnteredSection
            key={beat.id}
            document={document}
            beatId={beat.id}
            onDocumentChange={onDocumentChange}
            variant="liveSet"
          />
          <LiveSetInspectorPane
            regions={regions}
            document={document}
            beatId={beat.id}
            storyId={storyId}
            validationErrors={validationErrors}
            onDocumentChange={onDocumentChange}
          />
        </div>
      }
      right={
        <div className="flex flex-col gap-6 p-4">
          <ContainerGroup title="Hearable in this scene">
            <LiveSetHearableCatalogPanel
              host="liveSet"
              document={document}
              liveSetBeatId={beat.id}
              onDocumentChange={onDocumentChange}
              onListenerAdded={selectFollowListener}
            />
          </ContainerGroup>
          <ContainerGroup title="Emitted by this beat">
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              {LIVE_SET_EMITTED_EVENTS.map((entry) => (
                <li key={entry.code}>
                  {entry.label}{" "}
                  <code className="text-xs">{entry.code}</code>
                </li>
              ))}
            </ul>
          </ContainerGroup>
          <BeatAttributesFields
            document={document}
            beatId={beat.id}
            onDocumentChange={onDocumentChange}
            onBeatIdChange={onBeatIdChange}
          />
        </div>
      }
    />
  );
}