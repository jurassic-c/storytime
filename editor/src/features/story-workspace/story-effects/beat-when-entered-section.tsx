import type { StoryEffect } from "@storytime/schema";
import { useEffect, useState, type SyntheticEvent } from "react";

import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import { setBeatOnEnterEffects } from "@/features/story-workspace/story-graph-mutations";

import { StoryEffectListEditor } from "./story-effect-list-editor.js";

type BeatWhenEnteredSectionProps = {
  document: StoryGraphDocument;
  beatId: string;
  onDocumentChange: (next: StoryGraphDocument) => void;
  variant?: "default" | "liveSet";
};

export function BeatWhenEnteredSection({
  document,
  beatId,
  onDocumentChange,
  variant = "default",
}: BeatWhenEnteredSectionProps) {
  const beat = document.beats.find((item) => item.id === beatId);
  const effects = beat?.onEnter ?? [];
  const [expanded, setExpanded] = useState(effects.length > 0);

  useEffect(() => {
    if (effects.length > 0) {
      setExpanded(true);
    }
  }, [effects.length]);

  if (!beat) {
    return null;
  }

  const emptyHelper =
    variant === "liveSet"
      ? "Optional effects when play enters this Live Set beat."
      : "Optional effects when play enters this beat.";
  const expandedHelper = "Effects when play enters this beat (once per visit).";

  const persist = (nextEffects: StoryEffect[]) => {
    onDocumentChange(setBeatOnEnterEffects(document, beatId, nextEffects));
  };

  return (
    <section
      className="rounded-md border border-border bg-muted/20 p-3"
      aria-labelledby={`when-entered-${beatId}`}
    >
      <details
        open={expanded}
        onToggle={(event: SyntheticEvent<HTMLDetailsElement>) => {
          setExpanded(event.currentTarget.open);
        }}
      >
        <summary
          id={`when-entered-${beatId}`}
          className="cursor-pointer text-sm font-semibold [&::-webkit-details-marker]:inline"
        >
          <span>When entered</span>
          {effects.length === 0 && !expanded ? (
            <span className="mt-1 block text-xs font-normal text-muted-foreground">
              {emptyHelper}
            </span>
          ) : null}
        </summary>
        {expanded ? (
          <div className="mt-3 space-y-3">
            <p className="text-xs text-muted-foreground">
              {effects.length > 0 ? expandedHelper : emptyHelper}
            </p>
            <StoryEffectListEditor
              document={document}
              effects={effects}
              onEffectsChange={persist}
              listLabel="Effects"
            />
          </div>
        ) : null}
      </details>
    </section>
  );
}