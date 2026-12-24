import { readListenerApplyEffects, type LiveSetListener, type StoryEffect } from "@storytime/schema";

import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import { StoryEffectListEditor } from "@/features/story-workspace/story-effects/story-effect-list-editor";
import {
  setBeatListenerApplyEffects,
  setSceneRuleApplyEffects,
} from "@/features/story-workspace/story-graph-mutations";

type LiveSetApplyEffectsFieldsProps = {
  document: StoryGraphDocument;
  host: { kind: "sceneRules"; sceneId: string } | { kind: "beatListeners"; beatId: string };
  listener: LiveSetListener;
  onDocumentChange: (next: StoryGraphDocument) => void;
};

export function LiveSetApplyEffectsFields({
  document,
  host,
  listener,
  onDocumentChange,
}: LiveSetApplyEffectsFieldsProps) {
  const effects = readListenerApplyEffects(listener);

  const persist = (nextEffects: StoryEffect[]) => {
    let next = document;
    if (host.kind === "sceneRules") {
      next = setSceneRuleApplyEffects(document, host.sceneId, listener.id, nextEffects);
    } else {
      next = setBeatListenerApplyEffects(document, host.beatId, listener.id, nextEffects);
    }
    onDocumentChange(next);
  };

  return (
    <div className="rounded-md border border-dashed border-border bg-muted/20 p-3">
      <StoryEffectListEditor
        document={document}
        effects={effects}
        onEffectsChange={persist}
        listLabel="Apply effects"
        description={
          host.kind === "beatListeners"
            ? "State updates only while play remains on this beat."
            : "Scene-wide state updates while play remains anywhere in this scene."
        }
      />
    </div>
  );
}