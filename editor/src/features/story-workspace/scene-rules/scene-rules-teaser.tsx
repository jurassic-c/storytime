import { readSceneRules } from "@storytime/schema";
import { Link } from "react-router-dom";

import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import { buildSceneRulesPath } from "@/features/story-workspace/workspace-navigation";

type SceneRulesTeaserProps = {
  document: StoryGraphDocument;
  sceneId: string;
  storyId: string;
};

export function SceneRulesTeaser({ document, sceneId, storyId }: SceneRulesTeaserProps) {
  const scene = document.scenes.find((item) => item.id === sceneId);
  const count = scene ? readSceneRules(scene).length : 0;
  const rulesLabel = count === 1 ? "1 rule" : `${count} rules`;

  return (
    <div className="space-y-2 p-4" data-testid="scene-rules-teaser">
      <h3 className="text-sm font-semibold">Scene rules</h3>
      <p className="text-xs text-muted-foreground">
        <strong>{rulesLabel}</strong> listen anywhere in this scene. Scene-wide effects run after
        beat-local listeners on the same event.
      </p>
      <Link
        to={buildSceneRulesPath(storyId, sceneId)}
        className="inline-flex min-h-11 items-center rounded-md border border-border bg-background px-3 py-2 text-sm font-medium hover:bg-muted/40"
      >
        Edit scene rules
      </Link>
    </div>
  );
}