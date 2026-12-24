import { useEffect, useRef, useState } from "react";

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
  updateBeatPathConnection,
} from "@/features/story-workspace/story-graph-mutations";
import { ConnectionEditDialog } from "@/features/story-workspace/connection-edit-dialog";
import { isConvertedStoryDocument } from "@/features/story-workspace/live-set-editor.js";
import { MoveStepsEditor } from "@/features/story-workspace/inspector/move-steps-editor";
import { TimerBeatFields } from "@/features/story-workspace/inspector/timer-beat-fields";
import { NarrationShowContinueField } from "@/features/story-workspace/inspector/narration-show-continue-field";

import {
  CHANGE_ACTIVE_SET_EXTRAS_COPY,
  ChangeActiveSetBeatFields,
} from "../inspector/change-active-set-beat-fields.js";
import { BeatDeleteControl } from "../beat-delete-control.js";
import { BeatEmittedEventsPanel } from "./beat-emitted-events-panel.js";
import { BeatAttributesFields } from "./beat-attributes-fields.js";
import { BeatEditorHeader } from "./beat-editor-header.js";
import { ContainerGroup } from "./container-group.js";
import { EditorContainerShell } from "./editor-container-shell.js";
import { SceneCharactersPanel } from "./scene-characters-panel.js";
import type { ValidationIssueView } from "../validation-drawer.js";
import type { ValidationBeatEditorFocusState } from "../validation-issue-focus.js";
import { BeatWhenEnteredSection } from "../story-effects/beat-when-entered-section.js";
import { useConvertedBeatListenerRegions } from "../beat-listeners/beat-listeners-beat-section.js";
import { LiveSetBeatShell } from "../live-set/live-set-beat-shell.js";

export const CHOICE_BEAT_EXTRAS_COPY =
  "Choice beats have no attachments or reactions.";

export const MOVE_BEAT_EXTRAS_COPY =
  "Move beats have no attachments or reactions.";

type BeatContainerProps = {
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

function ChoiceExtrasSide() {
  return (
    <ContainerGroup title="Extras">
      <p className="text-sm text-muted-foreground">{CHOICE_BEAT_EXTRAS_COPY}</p>
    </ContainerGroup>
  );
}

function BeatParentSceneCharactersPanel({
  document,
  sceneId,
  storyId,
  beatId,
  onDocumentChange,
  validationWarnings = [],
}: {
  document: StoryGraphDocument;
  sceneId: string;
  storyId?: string;
  beatId: string;
  onDocumentChange: (next: StoryGraphDocument) => void;
  validationWarnings?: ValidationIssueView[];
}) {
  return (
    <SceneCharactersPanel
      document={document}
      sceneId={sceneId}
      storyId={storyId}
      beatId={beatId}
      surface="beat-editor"
      onDocumentChange={onDocumentChange}
      validationWarnings={validationWarnings}
    />
  );
}

function BeatAttributesColumn({
  document,
  beatId,
  onDocumentChange,
  onBeatIdChange,
  includeReactions,
}: {
  document: StoryGraphDocument;
  beatId: string;
  onDocumentChange: (next: StoryGraphDocument) => void;
  onBeatIdChange?: (beatId: string) => void;
  includeReactions: boolean;
}) {
  return (
    <div className="flex flex-col gap-6 p-4">
      <BeatAttributesFields
        document={document}
        beatId={beatId}
        onDocumentChange={onDocumentChange}
        onBeatIdChange={onBeatIdChange}
      />
      {includeReactions ? (
        <ContainerGroup title="Reactions">
          <BeatReactionsInspector
            document={document}
            beatId={beatId}
            columnLayout
            onReactionsChange={(id, reactions) => {
              onDocumentChange(setBeatReactions(document, id, reactions));
            }}
            onDocumentChange={onDocumentChange}
          />
        </ContainerGroup>
      ) : null}
    </div>
  );
}

export function BeatContainer({
  document,
  beatId,
  storyId,
  onDocumentChange,
  onBeatDeleted,
  onBeatIdChange,
  validationErrors = [],
  validationWarnings = [],
  validationBeatEditorFocus = null,
}: BeatContainerProps) {
  const selectedBeat = document.beats.find((beat) => beat.id === beatId);
  const centerFocusRef = useRef<HTMLDivElement>(null);
  const [connectionEditPathId, setConnectionEditPathId] = useState<string | null>(null);

  useEffect(() => {
    if (!validationBeatEditorFocus || validationBeatEditorFocus.beatId !== beatId) {
      return;
    }
    if (validationBeatEditorFocus.centerField === "timer-duration") {
      document.getElementById("timer-beat-duration-seconds")?.focus();
      return;
    }
    if (validationBeatEditorFocus.centerField === "move-steps") {
      centerFocusRef.current?.scrollIntoView({ block: "nearest" });
      centerFocusRef.current?.querySelector<HTMLElement>("input,select,button")?.focus();
    }
  }, [beatId, validationBeatEditorFocus]);

  const beatListenerFocusId =
    validationBeatEditorFocus?.beatId === beatId
      ? (validationBeatEditorFocus?.listenerId ?? null)
      : null;
  const beatListenerPanels = useConvertedBeatListenerRegions({
    document,
    beatId,
    onDocumentChange,
    validationFocusListenerId: beatListenerFocusId,
  });

  if (!selectedBeat) {
    return (
      <p className="p-4 text-sm text-muted-foreground">
        This beat is no longer in the story document.
      </p>
    );
  }

  if (selectedBeat.kind === "liveSet") {
    return (
      <LiveSetBeatShell
        document={document}
        beatId={selectedBeat.id}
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

  if (selectedBeat.kind === "changeActiveSet") {
    return (
      <EditorContainerShell
        mode="beat"
        exposeRegionLandmark={false}
        leftComplementaryLabel="Extras"
        rightComplementaryLabel="Attributes"
        leftWidthVariant="fields"
        rightWidthVariant="reactions"
        left={
          <div className="flex flex-col gap-6 p-4">
            {beatListenerPanels.left}
            <ContainerGroup title="Extras">
              <p className="text-sm text-muted-foreground">
                {CHANGE_ACTIVE_SET_EXTRAS_COPY}
              </p>
            </ContainerGroup>
          </div>
        }
        center={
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
            <BeatWhenEnteredSection
              key={selectedBeat.id}
              document={document}
              beatId={selectedBeat.id}
              onDocumentChange={onDocumentChange}
            />
            {beatListenerPanels.center}
          </div>
        }
        right={
          <div className="flex flex-col gap-6 p-4">
            <BeatAttributesFields
              document={document}
              beatId={selectedBeat.id}
              onDocumentChange={onDocumentChange}
              onBeatIdChange={onBeatIdChange}
            />
            <BeatEmittedEventsPanel document={document} beatId={selectedBeat.id} />
          </div>
        }
      />
    );
  }

  if (
    selectedBeat.kind === "narration" &&
    isConvertedStoryDocument(document)
  ) {
    const showContinue =
      selectedBeat.body != null &&
      typeof selectedBeat.body === "object" &&
      (selectedBeat.body as { showContinue?: boolean }).showContinue === true;

    return (
      <EditorContainerShell
        mode="beat"
        exposeRegionLandmark={false}
        leftComplementaryLabel="Characters"
        rightComplementaryLabel="Attributes"
        leftWidthVariant="fields"
        rightWidthVariant="reactions"
        left={
          <div className="flex min-h-0 flex-col gap-4 p-4">
            <BeatParentSceneCharactersPanel
              document={document}
              sceneId={selectedBeat.sceneId}
              storyId={storyId}
              beatId={selectedBeat.id}
              onDocumentChange={onDocumentChange}
              validationWarnings={validationWarnings}
            />
            {beatListenerPanels.left}
          </div>
        }
        center={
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
            <BeatWhenEnteredSection
              key={selectedBeat.id}
              document={document}
              beatId={selectedBeat.id}
              onDocumentChange={onDocumentChange}
            />
            {beatListenerPanels.center}
          </div>
        }
        right={
          <div className="flex flex-col gap-6 p-4">
            <BeatEmittedEventsPanel document={document} beatId={selectedBeat.id} />
            <BeatAttributesFields
              document={document}
              beatId={selectedBeat.id}
              onDocumentChange={onDocumentChange}
              onBeatIdChange={onBeatIdChange}
            />
          </div>
        }
      />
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
      <EditorContainerShell
        mode="beat"
        exposeRegionLandmark={false}
        leftComplementaryLabel="Characters"
        rightComplementaryLabel="Attributes"
        leftWidthVariant="fields"
        rightWidthVariant="reactions"
        left={
          <div className="flex min-h-0 flex-col gap-4 p-4">
            <BeatParentSceneCharactersPanel
              document={document}
              sceneId={selectedBeat.sceneId}
              storyId={storyId}
              beatId={selectedBeat.id}
              onDocumentChange={onDocumentChange}
              validationWarnings={validationWarnings}
            />
            {beatListenerPanels.left}
          </div>
        }
        center={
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
            <BeatWhenEnteredSection
              key={selectedBeat.id}
              document={document}
              beatId={selectedBeat.id}
              onDocumentChange={onDocumentChange}
            />
            {beatListenerPanels.center}
          </div>
        }
        right={
          <div className="flex flex-col gap-6 p-4">
            <BeatEmittedEventsPanel document={document} beatId={selectedBeat.id} />
            <BeatAttributesFields
              document={document}
              beatId={selectedBeat.id}
              onDocumentChange={onDocumentChange}
              onBeatIdChange={onBeatIdChange}
            />
          </div>
        }
      />
    );
  }

  if (selectedBeat.kind === "moveCharacter") {
    return (
      <EditorContainerShell
        mode="beat"
        exposeRegionLandmark={false}
        leftComplementaryLabel="Characters"
        rightComplementaryLabel="Attributes"
        leftWidthVariant="fields"
        rightWidthVariant="reactions"
        left={
          <div className="flex flex-col gap-6 p-4">
            <BeatParentSceneCharactersPanel
              document={document}
              sceneId={selectedBeat.sceneId}
              storyId={storyId}
              beatId={selectedBeat.id}
              onDocumentChange={onDocumentChange}
              validationWarnings={validationWarnings}
            />
            {beatListenerPanels.left}
            <ContainerGroup title="Extras">
              <p className="text-sm text-muted-foreground">{MOVE_BEAT_EXTRAS_COPY}</p>
            </ContainerGroup>
          </div>
        }
        center={
          <div className="space-y-4 p-4">
            <BeatEditorHeader beat={selectedBeat} />
            <BeatDeleteControl
              document={document}
              beatId={selectedBeat.id}
              onDocumentChange={onDocumentChange}
              onDeleted={onBeatDeleted}
            />
            <div ref={centerFocusRef}>
              <MoveStepsEditor
                document={document}
                beatId={selectedBeat.id}
                onDocumentChange={onDocumentChange}
              />
            </div>
            <BeatWhenEnteredSection
              key={selectedBeat.id}
              document={document}
              beatId={selectedBeat.id}
              onDocumentChange={onDocumentChange}
            />
            {beatListenerPanels.center}
          </div>
        }
        right={
          <div className="flex flex-col gap-6 p-4">
            <BeatEmittedEventsPanel document={document} beatId={selectedBeat.id} />
            <BeatAttributesFields
              document={document}
              beatId={selectedBeat.id}
              onDocumentChange={onDocumentChange}
              onBeatIdChange={onBeatIdChange}
            />
          </div>
        }
      />
    );
  }

  if (selectedBeat.kind === "timer") {
    return (
      <EditorContainerShell
        mode="beat"
        exposeRegionLandmark={false}
        leftComplementaryLabel="Characters"
        rightComplementaryLabel="Attributes"
        leftWidthVariant="fields"
        rightWidthVariant="reactions"
        left={
          <div className="flex flex-col gap-6 p-4">
            <BeatParentSceneCharactersPanel
              document={document}
              sceneId={selectedBeat.sceneId}
              storyId={storyId}
              beatId={selectedBeat.id}
              onDocumentChange={onDocumentChange}
              validationWarnings={validationWarnings}
            />
            {beatListenerPanels.left}
          </div>
        }
        center={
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
            <BeatWhenEnteredSection
              key={selectedBeat.id}
              document={document}
              beatId={selectedBeat.id}
              onDocumentChange={onDocumentChange}
            />
            {beatListenerPanels.center}
          </div>
        }
        right={
          <div className="flex flex-col gap-6 p-4">
            <BeatEmittedEventsPanel document={document} beatId={selectedBeat.id} />
            <BeatAttributesFields
              document={document}
              beatId={selectedBeat.id}
              onDocumentChange={onDocumentChange}
              onBeatIdChange={onBeatIdChange}
            />
          </div>
        }
      />
    );
  }

  if (selectedBeat.kind === "choice") {
    const convertedChoice = isConvertedStoryDocument(document);
  return (
    <>
      <EditorContainerShell
        mode="beat"
        exposeRegionLandmark={false}
        leftComplementaryLabel="Characters"
        rightComplementaryLabel="Attributes"
        leftWidthVariant="fields"
        rightWidthVariant="reactions"
        left={
          <div className="flex flex-col gap-6 p-4">
            <BeatParentSceneCharactersPanel
              document={document}
              sceneId={selectedBeat.sceneId}
              storyId={storyId}
              beatId={selectedBeat.id}
              onDocumentChange={onDocumentChange}
              validationWarnings={validationWarnings}
            />
            {beatListenerPanels.left}
            <ChoiceExtrasSide />
          </div>
        }
        center={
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
              onEditPathConnection={setConnectionEditPathId}
            />
            <BeatWhenEnteredSection
              key={selectedBeat.id}
              document={document}
              beatId={selectedBeat.id}
              onDocumentChange={onDocumentChange}
            />
            {beatListenerPanels.center}
          </div>
        }
        right={
          convertedChoice ? (
            <div className="flex flex-col gap-6 p-4">
              <BeatAttributesFields
                document={document}
                beatId={selectedBeat.id}
                onDocumentChange={onDocumentChange}
                onBeatIdChange={onBeatIdChange}
              />
              <BeatEmittedEventsPanel document={document} beatId={selectedBeat.id} />
            </div>
          ) : (
            <BeatAttributesColumn
              document={document}
              beatId={selectedBeat.id}
              onDocumentChange={onDocumentChange}
              onBeatIdChange={onBeatIdChange}
              includeReactions={false}
            />
          )
        }
      />
      <ConnectionEditDialog
        open={connectionEditPathId != null}
        document={document}
        pathId={connectionEditPathId}
        onOpenChange={(open) => {
          if (!open) {
            setConnectionEditPathId(null);
          }
        }}
        onSave={(pathId, patch) => {
          onDocumentChange(updateBeatPathConnection(document, pathId, patch));
        }}
      />
    </>
    );
  }

  return (
    <EditorContainerShell
      mode="beat"
      exposeRegionLandmark={false}
      leftComplementaryLabel="Attachments"
      rightComplementaryLabel="Attributes"
      rightWidthVariant="reactions"
      left={
        <div className="flex min-h-0 flex-col divide-y overflow-y-auto">
          <div className="p-4">
            <BeatParentSceneCharactersPanel
              document={document}
              sceneId={selectedBeat.sceneId}
              storyId={storyId}
              beatId={selectedBeat.id}
              onDocumentChange={onDocumentChange}
              validationWarnings={validationWarnings}
            />
          </div>
          <div className="p-4">
            <BeatAttachmentsInspector
              document={document}
              beatId={selectedBeat.id}
              columnLayout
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
          </div>
        </div>
      }
      center={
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
          <BeatWhenEnteredSection
            key={selectedBeat.id}
            document={document}
            beatId={selectedBeat.id}
            onDocumentChange={onDocumentChange}
          />
        </div>
      }
      right={
        <BeatAttributesColumn
          document={document}
          beatId={selectedBeat.id}
          onDocumentChange={onDocumentChange}
          onBeatIdChange={onBeatIdChange}
          includeReactions
        />
      }
    />
  );
}