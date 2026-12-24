import { readListenerFollowPathEdgeId, type LiveSetListener } from "@storytime/schema";

import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import type { ValidationIssueView } from "@/features/story-workspace/validation-drawer";

import { BeatListenersListenerInspector } from "../beat-listeners/beat-listeners-listener-inspector.js";
import { LiveSetListenerCanvas } from "./live-set-listener-canvas.js";
import { LiveSetListenerGraphToolbar } from "./live-set-listener-graph-toolbar.js";
import { LiveSetListenerInspector } from "./live-set-listener-inspector.js";
import { LiveSetScopeFootnote } from "./live-set-scope-footnote.js";
import type { LiveSetEditorRegions } from "./use-live-set-editor-regions.js";

function danglingFollowPathMessageForListener(
  validationErrors: ValidationIssueView[],
  beatId: string,
  listener: LiveSetListener,
): string | undefined {
  const followEdgeId = readListenerFollowPathEdgeId(listener);
  return validationErrors.find(
    (issue) =>
      issue.code === "DANGLING_LISTENER_FOLLOW_PATH" &&
      issue.beatId === beatId &&
      issue.edgeId === followEdgeId,
  )?.message;
}

type LiveSetGraphPaneProps = {
  regions: LiveSetEditorRegions;
  footnoteVariant?: "desktop" | "stacked";
};

/** Toolbar + canvas + footnote shared by both layouts. */
export function LiveSetGraphPane({ regions, footnoteVariant }: LiveSetGraphPaneProps) {
  const { activeRegion, canvasHasListeners, canvasLoading } = regions;
  return (
    <>
      {canvasHasListeners ? (
        <LiveSetListenerGraphToolbar
          mode={activeRegion === "beatListeners" ? "beatListeners" : "followPathListeners"}
        />
      ) : null}
      <LiveSetListenerCanvas loading={canvasLoading} hasListeners={canvasHasListeners} />
      {(regions.followListeners.length > 0 || regions.beatListenerCount > 0) && (
        <LiveSetScopeFootnote variant={footnoteVariant} />
      )}
    </>
  );
}

type LiveSetInspectorPaneProps = {
  regions: LiveSetEditorRegions;
  document: StoryGraphDocument;
  beatId: string;
  storyId?: string;
  validationErrors: ValidationIssueView[];
  onDocumentChange: (next: StoryGraphDocument) => void;
};

/** Follow-path or Beat listener inspector, whichever region is active. */
export function LiveSetInspectorPane({
  regions,
  document,
  beatId,
  storyId,
  validationErrors,
  onDocumentChange,
}: LiveSetInspectorPaneProps) {
  const { followSelectedListener, beatSelectedListener } = regions;
  return (
    <>
      {regions.showFollowInspector && followSelectedListener ? (
        <LiveSetListenerInspector
          document={document}
          storyId={storyId}
          liveSetBeatId={beatId}
          listener={followSelectedListener}
          onDocumentChange={onDocumentChange}
          danglingFollowPathMessage={danglingFollowPathMessageForListener(
            validationErrors,
            beatId,
            followSelectedListener,
          )}
        />
      ) : null}
      {regions.showBeatInspector && beatSelectedListener ? (
        <BeatListenersListenerInspector
          document={document}
          beatId={beatId}
          listener={beatSelectedListener}
          onDocumentChange={onDocumentChange}
        />
      ) : null}
    </>
  );
}
