import type { LiveSetListener } from "@storytime/schema";

import {
  beatDisplayName,
  locationDisplayName,
  setDisplayName,
} from "@/features/story-workspace/entity-display-name";
import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import {
  listLocationsOnSet,
  listStoryCharacters,
  sceneAttachedSets,
  updateBeatListener,
  updateLiveSetListener,
  updateSceneRuleListener,
} from "@/features/story-workspace/story-graph-mutations";

export type ListenerHost =
  | { kind: "liveSet"; beatId: string }
  | { kind: "sceneRules"; sceneId: string }
  | { kind: "beatListeners"; beatId: string };

type LiveSetListenerPayloadFieldsProps = {
  document: StoryGraphDocument;
  host: ListenerHost;
  listener: LiveSetListener;
  onDocumentChange: (next: StoryGraphDocument) => void;
};

function characterLabel(document: StoryGraphDocument, characterId: string): string {
  const character = listStoryCharacters(document).find((item) => item.id === characterId);
  return character?.name?.trim() || character?.title?.trim() || characterId;
}

export function LiveSetListenerPayloadFields({
  document,
  host,
  listener,
  onDocumentChange,
}: LiveSetListenerPayloadFieldsProps) {
  const beatId =
    host.kind === "sceneRules" ? undefined : host.beatId;
  const sceneId =
    host.kind === "sceneRules"
      ? host.sceneId
      : document.beats.find((beat) => beat.id === beatId)?.sceneId;
  const scene = document.scenes.find((item) => item.id === sceneId);
  const attachedCharacterIds = scene?.attachedCharacterIds ?? [];
  const characters = listStoryCharacters(document).filter((character) =>
    attachedCharacterIds.includes(character.id),
  );
  const attachedSets = sceneId ? sceneAttachedSets(document, sceneId) : [];
  const timerBeatsInScene = document.beats.filter(
    (beat) => beat.sceneId === sceneId && beat.kind === "timer",
  );

  const patchWhen = (patch: NonNullable<LiveSetListener["when"]>) => {
    const when = { ...listener.when, ...patch };
    if (host.kind === "sceneRules") {
      onDocumentChange(updateSceneRuleListener(document, host.sceneId, listener.id, { when }));
      return;
    }
    if (host.kind === "beatListeners") {
      onDocumentChange(updateBeatListener(document, host.beatId, listener.id, { when }));
      return;
    }
    onDocumentChange(updateLiveSetListener(document, host.beatId, listener.id, { when }));
  };

  const showCharacterSetFilters =
    listener.on === "characterEnteredSet" || listener.on === "characterLeftSet";
  const showLocationFilters = listener.on === "characterEnteredSetLocation";
  const showTimerFilters = listener.on === "timer.completed";

  if (!showCharacterSetFilters && !showLocationFilters && !showTimerFilters) {
    return null;
  }

  const locationSetId = listener.when?.setId ?? "";
  const locationOptions = locationSetId
    ? listLocationsOnSet(document, locationSetId)
    : [];

  return (
    <div className="space-y-3 rounded-md border border-dashed border-border p-3">
      {showTimerFilters ? (
        <>
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground" htmlFor="listener-filter-set">
              Set
            </label>
            <select
              id="listener-filter-set"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={listener.when?.setId ?? ""}
              onChange={(event) =>
                patchWhen({ setId: event.target.value || undefined })
              }
            >
              <option value="">Any set</option>
              {attachedSets.map((set) => (
                <option key={set.id} value={set.id}>
                  {setDisplayName(set)}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label
              className="text-xs font-medium text-muted-foreground"
              htmlFor="listener-filter-timer"
            >
              Timer beat
            </label>
            <select
              id="listener-filter-timer"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={listener.when?.timerBeatId ?? ""}
              onChange={(event) =>
                patchWhen({ timerBeatId: event.target.value || undefined })
              }
            >
              <option value="">Any Timer beat in this scene</option>
              {timerBeatsInScene.map((beat) => (
                <option key={beat.id} value={beat.id}>
                  {beatDisplayName(beat)}
                </option>
              ))}
            </select>
          </div>
        </>
      ) : null}

      {(showCharacterSetFilters || showLocationFilters) && (
        <div className="space-y-1">
          <label
            className="text-xs font-medium text-muted-foreground"
            htmlFor="listener-filter-character"
          >
            Character
          </label>
          <select
            id="listener-filter-character"
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={listener.when?.characterId ?? ""}
            onChange={(event) =>
              patchWhen({ characterId: event.target.value || undefined })
            }
          >
            <option value="">Any character</option>
            {characters.map((character) => (
              <option key={character.id} value={character.id}>
                {characterLabel(document, character.id)}
              </option>
            ))}
          </select>
        </div>
      )}

      {showCharacterSetFilters ? (
        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground" htmlFor="listener-filter-set-stage">
            Set
          </label>
          <select
            id="listener-filter-set-stage"
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={listener.when?.setId ?? ""}
            onChange={(event) =>
              patchWhen({ setId: event.target.value || undefined })
            }
          >
            <option value="">Any set</option>
            {attachedSets.map((set) => (
              <option key={set.id} value={set.id}>
                {setDisplayName(set)}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {showLocationFilters ? (
        <>
          <div className="space-y-1">
            <label
              className="text-xs font-medium text-muted-foreground"
              htmlFor="listener-filter-set-loc"
            >
              Set
            </label>
            <select
              id="listener-filter-set-loc"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={locationSetId}
              onChange={(event) =>
                patchWhen({
                  setId: event.target.value || undefined,
                  locationId: undefined,
                })
              }
            >
              <option value="">Choose set…</option>
              {attachedSets.map((set) => (
                <option key={set.id} value={set.id}>
                  {setDisplayName(set)}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label
              className="text-xs font-medium text-muted-foreground"
              htmlFor="listener-filter-location"
            >
              Location
            </label>
            <select
              id="listener-filter-location"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={listener.when?.locationId ?? ""}
              onChange={(event) =>
                patchWhen({ locationId: event.target.value || undefined })
              }
              disabled={!locationSetId}
            >
              <option value="">Any location</option>
              {locationOptions.map((location) => (
                <option key={location.id} value={location.id}>
                  {locationDisplayName(location)}
                </option>
              ))}
            </select>
          </div>
        </>
      ) : null}
    </div>
  );
}