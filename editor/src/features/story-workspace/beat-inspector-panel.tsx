import { BeatEditorBody } from "@/features/story-workspace/containers/beat-editor-body";
import { BeatEditorHeader } from "@/features/story-workspace/containers/beat-editor-header";
import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";

type BeatInspectorPanelProps = {
  document: StoryGraphDocument;
  beatId: string;
  onDocumentChange: (next: StoryGraphDocument) => void;
};

export function BeatInspectorPanel({
  document,
  beatId,
  onDocumentChange,
}: BeatInspectorPanelProps) {
  const selectedBeat = document.beats.find((beat) => beat.id === beatId);
  if (!selectedBeat) {
    return (
      <p className="text-sm text-muted-foreground">Select a beat on the canvas.</p>
    );
  }

  return (
    <>
      <BeatEditorHeader beat={selectedBeat} />
      <BeatEditorBody
        document={document}
        beatId={selectedBeat.id}
        onDocumentChange={onDocumentChange}
      />
    </>
  );
}