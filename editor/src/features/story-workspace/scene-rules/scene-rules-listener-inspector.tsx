import type { LiveSetListener } from "@storytime/schema";

import { SCENE_HEARABLE_EVENTS } from "@/features/story-workspace/live-set/scene-hearable-events.js";
import { LiveSetListenerPayloadFields } from "@/features/story-workspace/live-set/live-set-listener-payload-fields.js";
import { LiveSetApplyEffectsFields } from "@/features/story-workspace/live-set/live-set-apply-effects-fields.js";
import { LiveSetStateConditionFields } from "@/features/story-workspace/live-set/live-set-state-condition-fields.js";
import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import { beatDisplayName } from "@/features/story-workspace/entity-display-name";
import {
  setSceneRuleStateCondition,
  updateSceneRuleListener,
} from "@/features/story-workspace/story-graph-mutations";

type SceneRulesListenerInspectorProps = {
  document: StoryGraphDocument;
  sceneId: string;
  listener: LiveSetListener;
  onDocumentChange: (next: StoryGraphDocument) => void;
};

export function SceneRulesListenerInspector({
  document,
  sceneId,
  listener,
  onDocumentChange,
}: SceneRulesListenerInspectorProps) {
  const scene = document.scenes.find((item) => item.id === sceneId);
  const entryBeatId = scene?.entryBeatId ?? "";
  const sceneBeats = document.beats.filter((beat) => beat.sceneId === sceneId);
  return (
    <div className="space-y-4 rounded-md border border-border bg-card p-4">
      <h3 className="text-sm font-semibold">Listener inspector</h3>
      <div className="space-y-1">
        <label className="text-xs font-medium text-muted-foreground" htmlFor="scene-rule-event">
          Event
        </label>
        <select
          id="scene-rule-event"
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          value={listener.on ?? ""}
          onChange={(event) => {
            const on = event.target.value;
            const when =
              on === "beat.entered" || on === "beat.ended" ? { beatId: entryBeatId } : {};
            onDocumentChange(updateSceneRuleListener(document, sceneId, listener.id, { on, when }));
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
          <label
            className="text-xs font-medium text-muted-foreground"
            htmlFor="scene-rule-beat"
          >
            Beat in this scene
          </label>
          <select
            id="scene-rule-beat"
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={listener.when?.beatId ?? entryBeatId}
            onChange={(event) =>
              onDocumentChange(
                updateSceneRuleListener(document, sceneId, listener.id, {
                  when: { ...listener.when, beatId: event.target.value },
                }),
              )
            }
          >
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
        host={{ kind: "sceneRules", sceneId }}
        listener={listener}
        onDocumentChange={onDocumentChange}
      />

      <LiveSetStateConditionFields
        key={listener.id}
        document={document}
        listener={listener}
        onPersistCondition={(condition) =>
          onDocumentChange(setSceneRuleStateCondition(document, sceneId, listener.id, condition))
        }
      />

      <LiveSetApplyEffectsFields
        document={document}
        host={{ kind: "sceneRules", sceneId }}
        listener={listener}
        onDocumentChange={onDocumentChange}
      />
    </div>
  );
}