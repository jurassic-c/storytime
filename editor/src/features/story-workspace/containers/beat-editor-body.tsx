import { BeatAttachmentsInspector } from "@/features/story-workspace/inspector/beat-attachments";
import { BeatNarrationInspector } from "@/features/story-workspace/inspector/beat-narration";
import { BeatReactionsInspector } from "@/features/story-workspace/inspector/beat-reactions";
import { ChangeActiveSetBeatFields } from "@/features/story-workspace/inspector/change-active-set-beat-fields";
import { ChoiceOptionInspector } from "@/features/story-workspace/inspector/choice-option";
import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import {
  addInScenePath,
  addTimerAttachment,
  removeTimerAttachment,
  setBeatReactions,
  setChoicePromptText,
  setNarrationText,
  setTimerDurationSeconds,
  updateBeatPathLabel,
  updateBeatPathTarget,
} from "@/features/story-workspace/story-graph-mutations";

type BeatEditorBodyProps = {
  document: StoryGraphDocument;
  beatId: string;
  onDocumentChange: (next: StoryGraphDocument) => void;
};

export function BeatEditorBody({
  document,
  beatId,
  onDocumentChange,
}: BeatEditorBodyProps) {
  const selectedBeat = document.beats.find((beat) => beat.id === beatId);
  if (!selectedBeat) {
    return (
      <p className="text-sm text-muted-foreground">
        This beat is no longer in the story document.
      </p>
    );
  }

  if (selectedBeat.kind === "changeActiveSet") {
    return (
      <ChangeActiveSetBeatFields
        document={document}
        beatId={selectedBeat.id}
        onDocumentChange={onDocumentChange}
      />
    );
  }

  if (selectedBeat.kind === "narration") {
    return (
      <>
        <BeatNarrationInspector
          document={document}
          beatId={selectedBeat.id}
          onNarrationTextChange={(id, text) => {
            onDocumentChange(setNarrationText(document, id, text));
          }}
        />
        <div className="mt-6 space-y-6 border-t pt-4">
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
          <BeatReactionsInspector
            document={document}
            beatId={selectedBeat.id}
            onReactionsChange={(id, reactions) => {
              onDocumentChange(setBeatReactions(document, id, reactions));
            }}
            onDocumentChange={onDocumentChange}
          />
        </div>
      </>
    );
  }

  return (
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
        onDocumentChange(addInScenePath(document, id, undefined, { kind: "choice" }));
      }}
    />
  );
}