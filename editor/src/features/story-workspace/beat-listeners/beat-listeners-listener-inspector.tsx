import type { LiveSetListener } from "@storytime/schema";

import { LiveSetApplyEffectsFields } from "@/features/story-workspace/live-set/live-set-apply-effects-fields.js";
import { LiveSetListenerPayloadFields } from "@/features/story-workspace/live-set/live-set-listener-payload-fields.js";
import { LiveSetStateConditionFields } from "@/features/story-workspace/live-set/live-set-state-condition-fields.js";
import { SCENE_HEARABLE_EVENTS } from "@/features/story-workspace/live-set/scene-hearable-events.js";
import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import {
  setBeatListenerStateCondition,
  updateBeatListener,
} from "@/features/story-workspace/story-graph-mutations";

type BeatListenersListenerInspectorProps = {
  document: StoryGraphDocument;
  beatId: string;
  listener: LiveSetListener;
  onDocumentChange: (next: StoryGraphDocument) => void;
};

export function BeatListenersListenerInspector({
  document,
  beatId,
  listener,
  onDocumentChange,
}: BeatListenersListenerInspectorProps) {
  return (
    <div className="space-y-4 rounded-md border border-border bg-card p-4">
      <h3 className="text-sm font-semibold">Listener inspector</h3>
      <div className="space-y-1">
        <label className="text-xs font-medium text-muted-foreground" htmlFor="beat-listener-event">
          Event
        </label>
        <select
          id="beat-listener-event"
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          value={listener.on ?? ""}
          onChange={(event) => {
            const on = event.target.value;
            const when =
              on === "beat.entered" || on === "beat.ended" ? { beatId } : (listener.when ?? {});
            onDocumentChange(updateBeatListener(document, beatId, listener.id, { on, when }));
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

      <LiveSetListenerPayloadFields
        document={document}
        host={{ kind: "beatListeners", beatId }}
        listener={listener}
        onDocumentChange={onDocumentChange}
      />

      <LiveSetStateConditionFields
        key={listener.id}
        document={document}
        listener={listener}
        onPersistCondition={(condition) =>
          onDocumentChange(setBeatListenerStateCondition(document, beatId, listener.id, condition))
        }
      />

      <LiveSetApplyEffectsFields
        document={document}
        host={{ kind: "beatListeners", beatId }}
        listener={listener}
        onDocumentChange={onDocumentChange}
      />
    </div>
  );
}