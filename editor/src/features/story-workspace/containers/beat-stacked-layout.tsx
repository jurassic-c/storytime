import { BeatAttachmentsInspector } from "@/features/story-workspace/inspector/beat-attachments";
import { BeatNarrationInspector } from "@/features/story-workspace/inspector/beat-narration";
import { BeatReactionsInspector } from "@/features/story-workspace/inspector/beat-reactions";
import { ChoiceOptionInspector } from "@/features/story-workspace/inspector/choice-option";
import { DialogBeatEditor } from "@/features/story-workspace/inspector/dialog-beat-editor";
import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import {
  addInScenePath,
  addTimerAttachment,
  removeTimerAttachment,
  setBeatReactions,
  setChoicePromptText,
  setNarrationShowContinue,
  setNarrationText,
  setTimerDurationSeconds,
  updateBeatPathLabel,
  updateBeatPathTarget,
} from "@/features/story-workspace/story-graph-mutations";
import { isConvertedStoryDocument } from "@/features/story-workspace/live-set-editor.js";
import { MoveStepsEditor } from "@/features/story-workspace/inspector/move-steps-editor";
import { TimerBeatFields } from "@/features/story-workspace/inspector/timer-beat-fields";
import { NarrationShowContinueField } from "@/features/story-workspace/inspector/narration-show-continue-field";

import {
  CHANGE_ACTIVE_SET_EXTRAS_COPY,
  ChangeActiveSetBeatFields,
} from "../inspector/change-active-set-beat-fields.js";
import { MOVE_BEAT_EXTRAS_COPY } from "./beat-container.js";
import { BeatDeleteControl } from "../beat-delete-control.js";
import { BeatEmittedEventsPanel } from "./beat-emitted-events-panel.js";
import { BeatAttributesFields } from "./beat-attributes-fields.js";
import { BeatEditorHeader } from "./beat-editor-header.js";
import { ContainerGroup } from "./container-group.js";
import {
  SceneCharactersPanel,
  charactersAccordionSummary,
} from "./scene-characters-panel.js";
import { StackedAccordion } from "./stacked-accordion.js";
import type { ValidationIssueView } from "../validation-drawer.js";
import type { ValidationBeatEditorFocusState } from "../validation-issue-focus.js";
import { BeatListenersStackedSection } from "../beat-listeners/beat-listeners-beat-section.js";
import { LiveSetStackedBody } from "../live-set/live-set-stacked-body.js";

type BeatStackedLayoutProps = {
  document: StoryGraphDocument;
  beatId: string;
  storyId?: string;
  onDocumentChange: (next: StoryGraphDocument) => void;
  onBeatDeleted?: (successorBeatId: string) => void;
  onBeatIdChange?: (beatId: string) => void;
  validationErrors?: ValidationIssueView[];
  validationWarnings?: ValidationIssueView[];
  validationBeatEditorFocus?: ValidationBeatEditorFocusState | null;
};

export function BeatStackedLayout({
  document,
  beatId,
  storyId,
  onDocumentChange,
  onBeatDeleted,
  onBeatIdChange,
  validationErrors = [],
  validationWarnings = [],
  validationBeatEditorFocus = null,
}: BeatStackedLayoutProps) {
  const selectedBeat = document.beats.find((beat) => beat.id === beatId);
  if (!selectedBeat) {
    return (
      <p className="p-4 text-sm text-muted-foreground">
        This beat is no longer in the story document.
      </p>
    );
  }

  const beatListenerFocusId =
    validationBeatEditorFocus?.beatId === selectedBeat.id
      ? (validationBeatEditorFocus?.listenerId ?? null)
      : null;
  const beatListenersStacked =
    selectedBeat.kind === "liveSet" ? null : (
      <BeatListenersStackedSection
        document={document}
        beatId={selectedBeat.id}
        onDocumentChange={onDocumentChange}
        validationFocusListenerId={beatListenerFocusId}
      />
    );

  if (selectedBeat.kind === "changeActiveSet") {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="space-y-4 p-4">
          <BeatEditorHeader beat={selectedBeat} />
          <BeatDeleteControl
            document={document}
            beatId={selectedBeat.id}
            onDocumentChange={onDocumentChange}
            onDeleted={onBeatDeleted}
          />
          <ChangeActiveSetBeatFields
            document={document}
            beatId={selectedBeat.id}
            onDocumentChange={onDocumentChange}
          />
        </div>
        {beatListenersStacked}
        <StackedAccordion summary="Extras">
          <ContainerGroup title="Extras">
            <p className="text-sm text-muted-foreground">{CHANGE_ACTIVE_SET_EXTRAS_COPY}</p>
          </ContainerGroup>
        </StackedAccordion>
        <StackedAccordion summary="Attributes">
          <BeatAttributesFields
            document={document}
            beatId={selectedBeat.id}
            onDocumentChange={onDocumentChange}
            onBeatIdChange={onBeatIdChange}
            stackLayout
          />
        </StackedAccordion>
        <StackedAccordion summary="Emitted by this beat">
          <BeatEmittedEventsPanel document={document} beatId={selectedBeat.id} />
        </StackedAccordion>
      </div>
    );
  }

  if (selectedBeat.kind === "moveCharacter") {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="space-y-4 p-4">
          <BeatEditorHeader beat={selectedBeat} />
          <BeatDeleteControl
            document={document}
            beatId={selectedBeat.id}
            onDocumentChange={onDocumentChange}
            onDeleted={onBeatDeleted}
          />
          <MoveStepsEditor
            document={document}
            beatId={selectedBeat.id}
            onDocumentChange={onDocumentChange}
          />
        </div>
        <StackedAccordion summary={charactersAccordionSummary(document, selectedBeat.sceneId)}>
          <SceneCharactersPanel
            document={document}
            sceneId={selectedBeat.sceneId}
            storyId={storyId}
            beatId={selectedBeat.id}
            surface="beat-editor"
            onDocumentChange={onDocumentChange}
            validationWarnings={validationWarnings}
          />
        </StackedAccordion>
        {beatListenersStacked}
        <StackedAccordion summary="Extras">
          <ContainerGroup title="Extras">
            <p className="text-sm text-muted-foreground">{MOVE_BEAT_EXTRAS_COPY}</p>
          </ContainerGroup>
        </StackedAccordion>
        <StackedAccordion summary="Emitted by this beat">
          <BeatEmittedEventsPanel document={document} beatId={selectedBeat.id} />
        </StackedAccordion>
        <StackedAccordion summary="Attributes">
          <BeatAttributesFields
            document={document}
            beatId={selectedBeat.id}
            onDocumentChange={onDocumentChange}
            onBeatIdChange={onBeatIdChange}
            stackLayout
          />
        </StackedAccordion>
      </div>
    );
  }

  if (selectedBeat.kind === "liveSet") {
    return (
      <LiveSetStackedBody
        document={document}
        beat={selectedBeat}
        storyId={storyId}
        onDocumentChange={onDocumentChange}
        onBeatDeleted={onBeatDeleted}
        onBeatIdChange={onBeatIdChange}
        validationErrors={validationErrors}
        validationWarnings={validationWarnings}
        validationBeatEditorFocus={validationBeatEditorFocus}
      />
    );
  }

  if (selectedBeat.kind === "timer") {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="space-y-4 p-4">
          <BeatEditorHeader beat={selectedBeat} />
          <BeatDeleteControl
            document={document}
            beatId={selectedBeat.id}
            onDocumentChange={onDocumentChange}
            onDeleted={onBeatDeleted}
          />
          <TimerBeatFields
            document={document}
            beatId={selectedBeat.id}
            onDocumentChange={onDocumentChange}
          />
        </div>
        <StackedAccordion summary={charactersAccordionSummary(document, selectedBeat.sceneId)}>
          <SceneCharactersPanel
            document={document}
            sceneId={selectedBeat.sceneId}
            storyId={storyId}
            beatId={selectedBeat.id}
            surface="beat-editor"
            onDocumentChange={onDocumentChange}
            validationWarnings={validationWarnings}
          />
        </StackedAccordion>
        {beatListenersStacked}
        <StackedAccordion summary="Emitted by this beat">
          <BeatEmittedEventsPanel document={document} beatId={selectedBeat.id} />
        </StackedAccordion>
        <StackedAccordion summary="Attributes">
          <BeatAttributesFields
            document={document}
            beatId={selectedBeat.id}
            onDocumentChange={onDocumentChange}
            onBeatIdChange={onBeatIdChange}
            stackLayout
          />
        </StackedAccordion>
      </div>
    );
  }

  if (selectedBeat.kind === "choice") {
    const convertedChoice = isConvertedStoryDocument(document);
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="space-y-4 p-4">
          <BeatEditorHeader beat={selectedBeat} />
          <BeatDeleteControl
            document={document}
            beatId={selectedBeat.id}
            onDocumentChange={onDocumentChange}
            onDeleted={onBeatDeleted}
          />
          <ChoiceOptionInspector
            document={document}
            beatId={selectedBeat.id}
            onChoicePromptChange={(id, text) => {
              onDocumentChange(setChoicePromptText(document, id, text));
            }}
            onPathLabelChange={(pathId, label) => {
              onDocumentChange(updateBeatPathLabel(document, pathId, label));
            }}
            onPathTargetChange={(pathId, toBeatId) => {
              onDocumentChange(updateBeatPathTarget(document, pathId, toBeatId));
            }}
            onAddOption={(id) => {
              onDocumentChange(
                addInScenePath(document, id, undefined, { kind: "choice" }),
              );
            }}
          />
        </div>
        <StackedAccordion
          summary={charactersAccordionSummary(document, selectedBeat.sceneId)}
        >
          <SceneCharactersPanel
            document={document}
            sceneId={selectedBeat.sceneId}
            storyId={storyId}
            beatId={selectedBeat.id}
            surface="beat-editor"
            onDocumentChange={onDocumentChange}
            validationWarnings={validationWarnings}
          />
        </StackedAccordion>
        {convertedChoice ? beatListenersStacked : null}
        {convertedChoice ? (
          <StackedAccordion summary="Emitted by this beat">
            <BeatEmittedEventsPanel document={document} beatId={selectedBeat.id} />
          </StackedAccordion>
        ) : null}
        <StackedAccordion summary="Attributes">
          <BeatAttributesFields
            document={document}
            beatId={selectedBeat.id}
            onDocumentChange={onDocumentChange}
            onBeatIdChange={onBeatIdChange}
            stackLayout
          />
        </StackedAccordion>
      </div>
    );
  }

  if (selectedBeat.kind === "dialog" && isConvertedStoryDocument(document)) {
    const dialogFocusActive =
      validationBeatEditorFocus?.beatId === selectedBeat.id
        ? validationBeatEditorFocus
        : null;
    const focusDialogNodeId = dialogFocusActive?.dialogNodeId ?? null;
    const focusDialogToken = dialogFocusActive?.token;
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="space-y-4 p-4">
          <BeatEditorHeader beat={selectedBeat} />
          <BeatDeleteControl
            document={document}
            beatId={selectedBeat.id}
            onDocumentChange={onDocumentChange}
            onDeleted={onBeatDeleted}
          />
          <DialogBeatEditor
            document={document}
            beatId={selectedBeat.id}
            onDocumentChange={onDocumentChange}
            focusDialogNodeId={focusDialogNodeId}
            focusToken={focusDialogToken}
          />
        </div>
        <StackedAccordion
          summary={charactersAccordionSummary(document, selectedBeat.sceneId)}
        >
          <SceneCharactersPanel
            document={document}
            sceneId={selectedBeat.sceneId}
            storyId={storyId}
            beatId={selectedBeat.id}
            surface="beat-editor"
            onDocumentChange={onDocumentChange}
            validationWarnings={validationWarnings}
          />
        </StackedAccordion>
        {beatListenersStacked}
        <StackedAccordion summary="Emitted by this beat">
          <BeatEmittedEventsPanel document={document} beatId={selectedBeat.id} />
        </StackedAccordion>
        <StackedAccordion summary="Attributes">
          <BeatAttributesFields
            document={document}
            beatId={selectedBeat.id}
            onDocumentChange={onDocumentChange}
            onBeatIdChange={onBeatIdChange}
            stackLayout
          />
        </StackedAccordion>
      </div>
    );
  }

  if (isConvertedStoryDocument(document) && selectedBeat.kind === "narration") {
    const showContinue =
      selectedBeat.body != null &&
      typeof selectedBeat.body === "object" &&
      (selectedBeat.body as { showContinue?: boolean }).showContinue === true;

    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="space-y-4 p-4">
          <BeatEditorHeader beat={selectedBeat} />
          <BeatDeleteControl
            document={document}
            beatId={selectedBeat.id}
            onDocumentChange={onDocumentChange}
            onDeleted={onBeatDeleted}
          />
          <BeatNarrationInspector
            document={document}
            beatId={selectedBeat.id}
            onNarrationTextChange={(id, text) => {
              onDocumentChange(setNarrationText(document, id, text));
            }}
          />
          <NarrationShowContinueField
            checked={showContinue}
            onCheckedChange={(next) => {
              onDocumentChange(
                setNarrationShowContinue(document, selectedBeat.id, next),
              );
            }}
          />
        </div>
        <StackedAccordion
          summary={charactersAccordionSummary(document, selectedBeat.sceneId)}
        >
          <SceneCharactersPanel
            document={document}
            sceneId={selectedBeat.sceneId}
            storyId={storyId}
            beatId={selectedBeat.id}
            surface="beat-editor"
            onDocumentChange={onDocumentChange}
            validationWarnings={validationWarnings}
          />
        </StackedAccordion>
        {beatListenersStacked}
        <StackedAccordion summary="Emitted by this beat">
          <BeatEmittedEventsPanel document={document} beatId={selectedBeat.id} />
        </StackedAccordion>
        <StackedAccordion summary="Attributes">
          <BeatAttributesFields
            document={document}
            beatId={selectedBeat.id}
            onDocumentChange={onDocumentChange}
            onBeatIdChange={onBeatIdChange}
            stackLayout
          />
        </StackedAccordion>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="space-y-4 p-4">
        <BeatEditorHeader beat={selectedBeat} />
        <BeatDeleteControl
          document={document}
          beatId={selectedBeat.id}
          onDocumentChange={onDocumentChange}
          onDeleted={onBeatDeleted}
        />
        <BeatNarrationInspector
          document={document}
          beatId={selectedBeat.id}
          onNarrationTextChange={(id, text) => {
            onDocumentChange(setNarrationText(document, id, text));
          }}
        />
      </div>
      <StackedAccordion
        summary={charactersAccordionSummary(document, selectedBeat.sceneId)}
      >
        <SceneCharactersPanel
          document={document}
          sceneId={selectedBeat.sceneId}
          storyId={storyId}
          beatId={selectedBeat.id}
          surface="beat-editor"
          onDocumentChange={onDocumentChange}
          validationWarnings={validationWarnings}
        />
      </StackedAccordion>
      <StackedAccordion summary="Attachments">
        <BeatAttachmentsInspector
          document={document}
          beatId={selectedBeat.id}
          onAddTimer={(id) => {
            onDocumentChange(addTimerAttachment(document, id));
          }}
          onTimerDurationChange={(id, attachmentId, seconds) => {
            onDocumentChange(
              setTimerDurationSeconds(document, id, attachmentId, seconds),
            );
          }}
          onRemoveTimer={(id, attachmentId) => {
            onDocumentChange(removeTimerAttachment(document, id, attachmentId));
          }}
        />
      </StackedAccordion>
      <StackedAccordion summary="Attributes">
        <BeatAttributesFields
          document={document}
          beatId={selectedBeat.id}
          onDocumentChange={onDocumentChange}
          onBeatIdChange={onBeatIdChange}
          stackLayout
        />
      </StackedAccordion>
      <StackedAccordion summary="Reactions">
        <BeatReactionsInspector
          document={document}
          beatId={selectedBeat.id}
          columnLayout
          onReactionsChange={(id, reactions) => {
            onDocumentChange(setBeatReactions(document, id, reactions));
          }}
          onDocumentChange={onDocumentChange}
        />
      </StackedAccordion>
    </div>
  );
}