import { readBeatListeners, type LiveSetListener } from "@storytime/schema";
import { useEffect, useMemo, type ReactNode } from "react";

import { ContainerGroup } from "@/features/story-workspace/containers/container-group";
import { StackedAccordion } from "@/features/story-workspace/containers/stacked-accordion.js";
import { LiveSetListenerCanvas } from "@/features/story-workspace/live-set/live-set-listener-canvas.js";
import { ListenerSequenceList } from "@/features/story-workspace/live-set/listener-sequence-list.js";
import { useLiveSetListenerSelection } from "@/features/story-workspace/live-set/use-live-set-listener-selection.js";
import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";

import { isConvertedStoryDocument } from "@/features/story-workspace/live-set-editor.js";

import { BeatListenersListenerInspector } from "./beat-listeners-listener-inspector.js";

type BeatListenersRegionsInput = {
  document: StoryGraphDocument;
  beatId: string;
  onDocumentChange: (next: StoryGraphDocument) => void;
  validationFocusListenerId?: string | null;
  includeCenter?: boolean;
  onSelectListener?: (listenerId: string) => void;
};

export function useConvertedBeatListenerRegions({
  document,
  beatId,
  onDocumentChange,
  validationFocusListenerId = null,
  includeCenter = true,
  onSelectListener,
}: BeatListenersRegionsInput): {
  left: ReactNode | null;
  center: ReactNode | null;
  selectedListener: LiveSetListener | undefined;
  selectedListenerId: string | null;
  setSelectedListenerId: (listenerId: string) => void;
  graphLoading: boolean;
} {
  const beat = document.beats.find((item) => item.id === beatId);
  const listeners = useMemo(() => (beat ? readBeatListeners(beat) : []), [beat]);
  const { selectedListenerId, setSelectedListenerId, graphLoading, selectedListener } =
    useLiveSetListenerSelection(listeners);

  useEffect(() => {
    if (!validationFocusListenerId) {
      return;
    }
    if (!listeners.some((item) => item.id === validationFocusListenerId)) {
      return;
    }
    setSelectedListenerId(validationFocusListenerId);
  }, [listeners, validationFocusListenerId, setSelectedListenerId]);

  useEffect(() => {
    if (listeners.length > 0 && !selectedListenerId) {
      setSelectedListenerId(listeners[0]!.id);
    }
  }, [listeners, selectedListenerId, setSelectedListenerId]);

  if (!isConvertedStoryDocument(document) || !beat) {
    return {
      left: null,
      center: null,
      selectedListener: undefined,
      selectedListenerId: null,
      setSelectedListenerId,
      graphLoading,
    };
  }

  const left = (
    <ContainerGroup title="Beat listeners">
      <p className="mb-3 text-xs text-muted-foreground">
        Only while play is on this beat. Events on other beats won&apos;t run these listeners.
      </p>
      <ListenerSequenceList
        host="beatListeners"
        document={document}
        beatId={beatId}
        selectedListenerId={selectedListenerId}
        onSelectListener={(listenerId) => {
          setSelectedListenerId(listenerId);
          onSelectListener?.(listenerId);
        }}
        onDocumentChange={onDocumentChange}
      />
    </ContainerGroup>
  );

  const center = !includeCenter ? null : listeners.length === 0 ? null : (
      <div
        className="space-y-4 rounded-md border border-border bg-muted/10 p-4"
        aria-label="Beat listener graph and inspector"
      >
        <h3 className="text-sm font-semibold">
          {selectedListener ? `Beat listener` : "Beat listeners"}
        </h3>
        <LiveSetListenerCanvas loading={graphLoading} hasListeners={listeners.length > 0} />
        {selectedListener ? (
          <BeatListenersListenerInspector
            document={document}
            beatId={beatId}
            listener={selectedListener}
            onDocumentChange={onDocumentChange}
          />
        ) : null}
      </div>
    );

  return {
    left,
    center,
    selectedListener,
    selectedListenerId,
    setSelectedListenerId,
    graphLoading,
  };
}

export function BeatListenersStackedSection({
  document,
  beatId,
  onDocumentChange,
  validationFocusListenerId = null,
}: BeatListenersRegionsInput) {
  const panels = useConvertedBeatListenerRegions({
    document,
    beatId,
    onDocumentChange,
    validationFocusListenerId,
  });
  if (!panels.left) {
    return null;
  }
  return (
    <>
      <StackedAccordion summary="Beat listeners">
        <div className="p-4">{panels.left}</div>
      </StackedAccordion>
      {panels.center ? (
        <StackedAccordion summary="Beat listener graph">
          <div className="p-4">{panels.center}</div>
        </StackedAccordion>
      ) : null}
    </>
  );
}