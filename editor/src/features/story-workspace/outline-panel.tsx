import { Button } from "@/components/ui/button";

import {
  actDisplayName,
  sceneDisplayName,
} from "./entity-display-name.js";
import type { StoryGraphDocument } from "./story-document-types.js";
import { listScenesForAct } from "./story-graph-mutations.js";

export type OutlineRow =
  | { kind: "act"; key: string; label: string }
  | { kind: "scene"; key: string; label: string; sceneId: string }
  | { kind: "beat"; key: string; label: string; sceneId: string };

export function buildOutlineRows(document: StoryGraphDocument): OutlineRow[] {
  const beatsByScene = new Map<string, StoryGraphDocument["beats"]>();
  for (const beat of document.beats) {
    const list = beatsByScene.get(beat.sceneId) ?? [];
    list.push(beat);
    beatsByScene.set(beat.sceneId, list);
  }

  const acts = [...document.acts].sort(
    (left, right) => (left.order ?? 0) - (right.order ?? 0),
  );

  return acts.flatMap((act) => {
    const scenes = listScenesForAct(document, act.id);
    return [
      { kind: "act" as const, key: act.id, label: actDisplayName(act) },
      ...scenes.flatMap((scene) => {
        const beats = beatsByScene.get(scene.id) ?? [];
        return [
          {
            kind: "scene" as const,
            key: scene.id,
            label: sceneDisplayName(scene),
            sceneId: scene.id,
          },
          ...beats.map((beat) => ({
            kind: "beat" as const,
            key: beat.id,
            label:
              beat.name?.trim().length
                ? beat.name
                : beat.title?.trim().length
                  ? beat.title
                  : "Entry beat",
            sceneId: scene.id,
          })),
        ];
      }),
    ];
  });
}

type OutlinePanelProps = {
  document: StoryGraphDocument;
  selectedSceneId?: string | null;
  selectedActId?: string | null;
  selectedBeatId?: string | null;
  onSelectScene?: (sceneId: string) => void;
  onSelectBeat?: (beatId: string, sceneId: string) => void;
  onOpenBeat?: (beatId: string, sceneId: string) => void;
  onBeatLabelDoubleClick?: (beatId: string, sceneId: string) => void;
  onSelectAct?: (actId: string) => void;
};

export function OutlinePanel({
  document,
  selectedSceneId,
  selectedActId,
  selectedBeatId,
  onSelectScene,
  onSelectBeat,
  onOpenBeat,
  onBeatLabelDoubleClick,
  onSelectAct,
}: OutlinePanelProps) {
  const rows = buildOutlineRows(document);
  const beatHighlighted = selectedBeatId != null && selectedBeatId !== "";

  return (
    <aside
      className="w-full shrink-0 border-b p-4 lg:w-64 lg:border-b-0 lg:border-r"
      aria-label="Outline"
    >
      <p className="mb-3 text-sm font-medium text-muted-foreground">Outline</p>
      <ul role="tree" aria-label="Outline" className="space-y-1 text-sm">
        {rows.map((row) => {
          if (row.kind === "act") {
            const selected =
              selectedActId === row.key && selectedSceneId == null && !beatHighlighted;
            return (
              <li key={row.key} role="treeitem">
                <button
                  type="button"
                  className={`w-full rounded px-1 py-0.5 text-left font-medium hover:bg-muted ${
                    selected ? "bg-muted text-foreground" : "text-foreground"
                  }`}
                  aria-current={selected ? "true" : undefined}
                  aria-label={`${row.label}, go to Act / Scene graph`}
                  onClick={() => onSelectAct?.(row.key)}
                >
                  {row.label}
                </button>
              </li>
            );
          }
          if (row.kind === "scene") {
            const selected =
              selectedSceneId === row.sceneId && !beatHighlighted;
            return (
              <li key={row.key} role="treeitem" className="pl-3">
                <button
                  type="button"
                  className={`w-full rounded px-1 py-0.5 text-left hover:bg-muted ${
                    selected ? "bg-muted font-medium text-foreground" : "text-foreground"
                  }`}
                  aria-current={selected ? "true" : undefined}
                  onClick={() => onSelectScene?.(row.sceneId)}
                >
                  {row.label}
                </button>
              </li>
            );
          }
          const selected = selectedBeatId === row.key;
          const openBeat = () => onOpenBeat?.(row.key, row.sceneId);
          const openFromLabelDoubleClick = () =>
            onBeatLabelDoubleClick?.(row.key, row.sceneId);
          return (
            <li key={row.key} role="treeitem" className="pl-6">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  className={`min-w-0 flex-1 truncate rounded px-1 py-0.5 text-left hover:bg-muted ${
                    selected
                      ? "bg-muted font-medium text-foreground"
                      : "text-muted-foreground"
                  }`}
                  aria-current={selected ? "true" : undefined}
                  onClick={() => onSelectBeat?.(row.key, row.sceneId)}
                  onDoubleClick={(event) => {
                    event.preventDefault();
                    openFromLabelDoubleClick();
                  }}
                >
                  {row.label}
                </button>
                {onOpenBeat ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 shrink-0 px-2 text-xs"
                    aria-label="Open beat"
                    onClick={(event) => {
                      event.stopPropagation();
                      openBeat();
                    }}
                  >
                    Open
                  </Button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}