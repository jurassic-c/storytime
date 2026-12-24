import {
  readBeatListeners,
  readLiveSetBody,
  type LiveSetListener,
} from "@storytime/schema";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import type { ValidationBeatEditorFocusState } from "@/features/story-workspace/validation-issue-focus";

import { useConvertedBeatListenerRegions } from "../beat-listeners/beat-listeners-beat-section.js";
import { useLiveSetListenerSelection } from "./use-live-set-listener-selection.js";

export type LiveSetEditorRegion = "beatListeners" | "followPathListeners";

type UseLiveSetEditorRegionsInput = {
  document: StoryGraphDocument;
  beatId: string;
  onDocumentChange: (next: StoryGraphDocument) => void;
  validationBeatEditorFocus?: ValidationBeatEditorFocusState | null;
  /** Test / Storybook override; otherwise derived while the listener graph hydrates. */
  graphLoadingOverride?: boolean;
};

export type LiveSetEditorRegions = {
  activeRegion: LiveSetEditorRegion;
  followListeners: LiveSetListener[];
  beatListenerCount: number;
  followSelectedListenerId: string | null;
  followSelectedListener: LiveSetListener | undefined;
  beatSelectedListener: LiveSetListener | undefined;
  /** Left-column / accordion body for the Beat listeners list. */
  beatListenersLeft: ReactNode | null;
  selectFollowListener: (listenerId: string) => void;
  canvasLoading: boolean;
  canvasHasListeners: boolean;
  showFollowInspector: boolean;
  showBeatInspector: boolean;
};

/**
 * Shared selection / active-region / validation-focus state for both Live Set
 * layouts (desktop shell and stacked body). Always call before any early return.
 */
export function useLiveSetEditorRegions({
  document,
  beatId,
  onDocumentChange,
  validationBeatEditorFocus = null,
  graphLoadingOverride,
}: UseLiveSetEditorRegionsInput): LiveSetEditorRegions {
  const beat = document.beats.find((item) => item.id === beatId);
  const followListeners = useMemo(
    () => (beat ? readLiveSetBody(beat).listeners : []),
    [beat],
  );
  const beatListenersOnBeat = useMemo(
    () => (beat ? readBeatListeners(beat) : []),
    [beat],
  );
  const {
    selectedListenerId: followSelectedListenerId,
    setSelectedListenerId: setFollowSelectedListenerId,
    graphLoading: followGraphLoading,
    selectedListener: followSelectedListener,
  } = useLiveSetListenerSelection(followListeners);

  const [activeRegion, setActiveRegion] = useState<LiveSetEditorRegion>("followPathListeners");
  const lastValidationFocusKeyRef = useRef<string | null>(null);

  const {
    left: beatListenersLeft,
    selectedListener: beatSelectedListener,
    setSelectedListenerId: setBeatSelectedListenerId,
    graphLoading: beatGraphLoading,
  } = useConvertedBeatListenerRegions({
    document,
    beatId,
    onDocumentChange,
    includeCenter: false,
    onSelectListener: () => setActiveRegion("beatListeners"),
  });

  const selectFollowListener = useCallback(
    (listenerId: string) => {
      setActiveRegion("followPathListeners");
      setFollowSelectedListenerId(listenerId);
    },
    [setFollowSelectedListenerId],
  );

  useEffect(() => {
    if (followListeners.length === 0 && beatListenersOnBeat.length > 0) {
      setActiveRegion((region) =>
        region === "followPathListeners" ? "beatListeners" : region,
      );
    }
  }, [beatListenersOnBeat.length, followListeners.length]);

  // Validation focus: apply once per (beat, listener, token) so the author's later
  // selections are not overridden, while a fresh token (new drawer click) refocuses.
  const focusBeatId = validationBeatEditorFocus?.beatId;
  const focusListenerId = validationBeatEditorFocus?.listenerId;
  const focusToken = validationBeatEditorFocus?.token;
  useEffect(() => {
    if (!beat || focusBeatId !== beatId) {
      lastValidationFocusKeyRef.current = null;
      return;
    }
    if (!focusListenerId) {
      return;
    }
    const key = `${beatId}:${focusListenerId}:${focusToken ?? 0}`;
    if (lastValidationFocusKeyRef.current === key) {
      return;
    }
    lastValidationFocusKeyRef.current = key;
    if (beatListenersOnBeat.some((item) => item.id === focusListenerId)) {
      setBeatSelectedListenerId(focusListenerId);
      setActiveRegion("beatListeners");
      return;
    }
    if (followListeners.some((item) => item.id === focusListenerId)) {
      setFollowSelectedListenerId(focusListenerId);
      setActiveRegion("followPathListeners");
    }
  }, [
    beat,
    beatId,
    beatListenersOnBeat,
    followListeners,
    focusBeatId,
    focusListenerId,
    focusToken,
    setBeatSelectedListenerId,
    setFollowSelectedListenerId,
  ]);

  const beatListenerCount = beatListenersOnBeat.length;
  const canvasLoading =
    graphLoadingOverride ??
    (activeRegion === "beatListeners" ? beatGraphLoading : followGraphLoading);
  const canvasHasListeners =
    activeRegion === "followPathListeners" ? followListeners.length > 0 : beatListenerCount > 0;

  return {
    activeRegion,
    followListeners,
    beatListenerCount,
    followSelectedListenerId,
    followSelectedListener,
    beatSelectedListener,
    beatListenersLeft,
    selectFollowListener,
    canvasLoading,
    canvasHasListeners,
    showFollowInspector:
      activeRegion === "followPathListeners" && followSelectedListener != null,
    showBeatInspector: activeRegion === "beatListeners" && beatSelectedListener != null,
  };
}
