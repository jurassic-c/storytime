import {
  readListenerApplyEffects,
  readListenerFollowPathEdgeId,
  type LiveSetListener,
} from "@storytime/schema";

import { SCENE_HEARABLE_EVENTS } from "./scene-hearable-events.js";
import { LiveSetListenerPayloadFields } from "./live-set-listener-payload-fields.js";
import { LiveSetStateConditionFields } from "./live-set-state-condition-fields.js";
import { listenerStateConditionSummary } from "@storytime/schema";
import { Link } from "react-router-dom";

import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import { beatDisplayName } from "@/features/story-workspace/entity-display-name";
import {
  listOutgoingPathsFromBeat,
  removeLiveSetListenerApplyEffects,
  setLiveSetListenerFollowPath,
  setLiveSetListenerStateCondition,
  updateLiveSetListener,
} from "@/features/story-workspace/story-graph-mutations";

type LiveSetListenerInspectorProps = {
  document: StoryGraphDocument;
  storyId?: string;
  liveSetBeatId: string;
  listener: LiveSetListener;
  onDocumentChange: (next: StoryGraphDocument) => void;
  danglingFollowPathMessage?: string;
};

function pathLabel(
  document: StoryGraphDocument,
  edge: StoryGraphDocument["edges"]["beat"][number],
): string {
  const target = document.beats.find((beat) => beat.id === edge.toBeatId);
  const targetName = target ? beatDisplayName(target) : edge.toBeatId ?? "—";
  return edge.label?.trim() ? edge.label : `Go to → ${targetName}`;
}

export function LiveSetListenerInspector({
  document,
  storyId,
  liveSetBeatId,
  listener,
  onDocumentChange,
  danglingFollowPathMessage,
}: LiveSetListenerInspectorProps) {
  const sceneId = document.beats.find((beat) => beat.id === liveSetBeatId)?.sceneId;
  const sceneBeats = document.beats.filter(
    (beat) => beat.sceneId === sceneId && beat.id !== liveSetBeatId,
  );
  const outgoing = listOutgoingPathsFromBeat(document, liveSetBeatId);
  const followEdgeId = readListenerFollowPathEdgeId(listener) ?? "";
  const followPathInvalid = Boolean(danglingFollowPathMessage);
  const danglingFollowEdgeSelected =
    followPathInvalid &&
    followEdgeId.length > 0 &&
    !outgoing.some((edge) => edge.id === followEdgeId);
  const legacyApplyEffects = readListenerApplyEffects(listener);

  return (
    <div className="space-y-4 rounded-md border border-border bg-card p-4">
      <h3 className="text-sm font-semibold">Listener inspector</h3>
      {legacyApplyEffects.length > 0 ? (
        <div
          className="space-y-2 rounded-md border border-destructive/40 bg-destructive/5 p-3"
          role="alert"
        >
          <p className="text-sm text-destructive">
            Live Set listeners only choose paths. Move these effects to Scene rules or a beat
            listener.
          </p>
          <button
            type="button"
            className="rounded-md border border-input bg-background px-3 py-1.5 text-sm font-medium"
            onClick={() =>
              onDocumentChange(
                removeLiveSetListenerApplyEffects(document, liveSetBeatId, listener.id),
              )
            }
          >
            Remove apply effects
          </button>
        </div>
      ) : null}
      <div className="space-y-1">
        <label className="text-xs font-medium text-muted-foreground" htmlFor="listener-event">
          Event
        </label>
        <select
          id="listener-event"
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          value={listener.on ?? ""}
          onChange={(event) => {
            const on = event.target.value;
            const when =
              on === "beat.entered" || on === "beat.ended"
                ? { beatId: liveSetBeatId }
                : {};
            onDocumentChange(
              updateLiveSetListener(document, liveSetBeatId, listener.id, {
                on,
                when,
              }),
            );
          }}
        >
          <option value="">Choose event…</option>
          {SCENE_HEARABLE_EVENTS.map((entry) => (
            <option key={entry.code} value={entry.code}>
              {entry.label}
            </option>
          ))}
        </select>
      </div>

      {(listener.on === "beat.entered" || listener.on === "beat.ended") && (
        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground" htmlFor="listener-beat">
            Beat in this scene
          </label>
          <select
            id="listener-beat"
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={listener.when?.beatId ?? liveSetBeatId}
            onChange={(event) =>
              onDocumentChange(
                updateLiveSetListener(document, liveSetBeatId, listener.id, {
                  when: { ...listener.when, beatId: event.target.value },
                }),
              )
            }
          >
            <option value={liveSetBeatId}>This Live Set</option>
            {sceneBeats.map((beat) => (
              <option key={beat.id} value={beat.id}>
                {beatDisplayName(beat)} ({beat.kind})
              </option>
            ))}
          </select>
        </div>
      )}

      <LiveSetListenerPayloadFields
        document={document}
        host={{ kind: "liveSet", beatId: liveSetBeatId }}
        listener={listener}
        onDocumentChange={onDocumentChange}
      />

      <div className="space-y-1">
        <label className="text-xs font-medium text-muted-foreground" htmlFor="listener-follow">
          Outgoing path
        </label>
        {outgoing.length === 0 && !danglingFollowEdgeSelected ? (
          <p className="text-sm text-muted-foreground">
            No outgoing paths from this Live Set yet.{" "}
            {storyId && sceneId ? (
              <Link
                className="font-medium text-foreground underline"
                to={`/stories/${storyId}/scenes/${sceneId}`}
              >
                Add path on scene graph
              </Link>
            ) : (
              <strong>Add path on scene graph</strong>
            )}
            .
          </p>
        ) : (
          <select
            id="listener-follow"
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            aria-invalid={followPathInvalid || undefined}
            aria-describedby={followPathInvalid ? "listener-follow-error" : undefined}
            value={followEdgeId}
            onChange={(event) =>
              onDocumentChange(
                setLiveSetListenerFollowPath(
                  document,
                  liveSetBeatId,
                  listener.id,
                  event.target.value,
                ),
              )
            }
          >
            <option value="">Choose path…</option>
            {danglingFollowEdgeSelected ? (
              <option value={followEdgeId}>Path no longer exists</option>
            ) : null}
            {outgoing.map((edge) => (
              <option key={edge.id} value={edge.id}>
                {pathLabel(document, edge)}
              </option>
            ))}
          </select>
        )}
        {followPathInvalid && danglingFollowPathMessage ? (
          <p id="listener-follow-error" className="text-sm text-destructive" role="alert">
            {danglingFollowPathMessage.replace(/^[^:]+:\s*/, "")}
          </p>
        ) : null}
      </div>

      <LiveSetStateConditionFields
        key={listener.id}
        document={document}
        listener={listener}
        onPersistCondition={(condition) =>
          onDocumentChange(
            setLiveSetListenerStateCondition(document, liveSetBeatId, listener.id, condition),
          )
        }
      />

    </div>
  );
}

function listenerSummaryLabelWithCondition(
  base: string,
  listener: LiveSetListener,
): string {
  const conditionHint = listenerStateConditionSummary(listener);
  if (!conditionHint) {
    return base;
  }
  return `${base} · ${conditionHint}`;
}

export type ListenerSummaryHost =
  | { kind: "liveSet"; liveSetBeatId: string }
  | { kind: "sceneRules" }
  | { kind: "beatListeners"; hostBeatId: string };

export function listenerSummaryLabel(
  document: StoryGraphDocument,
  host: ListenerSummaryHost,
  listener: LiveSetListener,
): string {
  const liveSetBeatId = host.kind === "liveSet" ? host.liveSetBeatId : undefined;

  if (listener.on === "beat.entered") {
    const beatId = listener.when?.beatId ?? liveSetBeatId;
    if (host.kind === "liveSet" && beatId === liveSetBeatId) {
      return listenerSummaryLabelWithCondition("Beat enters · This Live Set", listener);
    }
    const beat = document.beats.find((item) => item.id === beatId);
    const base = beat ? `Beat enters · ${beatDisplayName(beat)}` : "Beat enters";
    return listenerSummaryLabelWithCondition(base, listener);
  }
  if (listener.on === "beat.ended") {
    const beatId = listener.when?.beatId ?? liveSetBeatId;
    if (host.kind === "liveSet" && beatId === liveSetBeatId) {
      return listenerSummaryLabelWithCondition("Beat ends · This Live Set", listener);
    }
    const beat = document.beats.find((item) => item.id === beatId);
    const base = beat ? `Beat ends · ${beatDisplayName(beat)}` : "Beat ends";
    return listenerSummaryLabelWithCondition(base, listener);
  }
  if (listener.on === "timer.completed") {
    return listenerSummaryLabelWithCondition("Timer finished", listener);
  }
  if (listener.on === "characterEnteredSetLocation") {
    return listenerSummaryLabelWithCondition("Character enters location", listener);
  }
  if (listener.on === "characterEnteredSet") {
    return listenerSummaryLabelWithCondition("Character entered set", listener);
  }
  if (listener.on === "characterLeftSet") {
    return listenerSummaryLabelWithCondition("Character left set", listener);
  }
  const base = listener.on ? listener.on : "Choose event…";
  return listenerSummaryLabelWithCondition(base, listener);
}