import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import {
  setChangeActiveSetBeat,
  setChangeActiveSetLocationOverride,
} from "@/features/story-workspace/story-graph-mutations";

export const CHANGE_ACTIVE_SET_CALLOUT_COPY =
  "Silent camera cut to the chosen set. Characters present on that set appear on stage—with or without a location. Does not enter or leave sets and does not emit movement events. Use the next beat for Enter set, Leave set, or Move.";

export const CHANGE_ACTIVE_SET_EXTRAS_COPY =
  "No Characters column on this beat—play-start presence is edited on the scene graph or other beat types. Here you configure the camera cut and optional location overrides only.";

export const CHANGE_ACTIVE_SET_PLAY_START_READOUT_HELPER =
  "From scene Characters play-start flags only—enter set / leave set on earlier beats can change who is present when this cut runs.";

const KEEP_CURRENT_VALUE = "";
const CLEAR_LOCATION_VALUE = "__clear__";

type ChangeActiveSetBeatFieldsProps = {
  document: StoryGraphDocument;
  beatId: string;
  onDocumentChange: (next: StoryGraphDocument) => void;
};

function characterLabel(document: StoryGraphDocument, characterId: string): string {
  const character = document.libraries.characters?.find((item) => item.id === characterId);
  return character?.name ?? character?.title ?? characterId;
}

function readCutBody(beat: StoryGraphDocument["beats"][number]): {
  setId: string;
  characterLocationOverrides: Record<string, string | null>;
} {
  const body =
    beat.body && typeof beat.body === "object" && beat.body !== null
      ? (beat.body as {
          setId?: string;
          characterLocationOverrides?: Record<string, string | null>;
        })
      : {};
  return {
    setId: typeof body.setId === "string" ? body.setId : "",
    characterLocationOverrides: body.characterLocationOverrides ?? {},
  };
}

function formatPlayStartPresentLine(
  document: StoryGraphDocument,
  scene: StoryGraphDocument["scenes"][number],
  characterId: string,
  setId: string,
): string | null {
  const entry = scene.characterSetPlayStart?.[characterId]?.[setId];
  if (!entry?.present) {
    return null;
  }
  const name = characterLabel(document, characterId);
  const locationId = entry.locationId;
  if (!locationId) {
    return `${name} (no location)`;
  }
  const set = document.libraries.sets?.find((item) => item.id === setId);
  const location = set?.locations?.find((item) => item.id === locationId);
  const locationLabel = location?.name ?? location?.title ?? locationId;
  return `${name} (${locationLabel})`;
}

function overrideSelectValue(
  characterId: string,
  overrides: Record<string, string | null>,
): string {
  if (!(characterId in overrides)) {
    return KEEP_CURRENT_VALUE;
  }
  const value = overrides[characterId];
  if (value === null) {
    return CLEAR_LOCATION_VALUE;
  }
  return value ?? KEEP_CURRENT_VALUE;
}

export function ChangeActiveSetBeatFields({
  document,
  beatId,
  onDocumentChange,
}: ChangeActiveSetBeatFieldsProps) {
  const beat = document.beats.find((item) => item.id === beatId);
  const scene = beat
    ? document.scenes.find((item) => item.id === beat.sceneId)
    : undefined;
  if (!beat || beat.kind !== "changeActiveSet" || !scene) {
    return null;
  }

  const { setId: selectedSetId, characterLocationOverrides } = readCutBody(beat);
  const attachedSetIds = scene.attachedSetIds ?? [];
  const librarySets = document.libraries.sets ?? [];
  const targetSet = librarySets.find((item) => item.id === selectedSetId);
  const targetSetLabel = targetSet?.name ?? targetSet?.title ?? selectedSetId;
  const locationsOnTarget = targetSet?.locations ?? [];
  const castCharacterIds = scene.attachedCharacterIds ?? [];

  const playStartPresentLines = castCharacterIds
    .map((characterId) =>
      formatPlayStartPresentLine(document, scene, characterId, selectedSetId),
    )
    .filter((line): line is string => line != null);

  return (
    <div className="space-y-4">
      <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
        {CHANGE_ACTIVE_SET_CALLOUT_COPY}
      </p>
      <div className="space-y-2">
        <label className="text-sm font-medium" htmlFor="change-active-set-target">
          Set to activate
        </label>
        <select
          id="change-active-set-target"
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          value={selectedSetId}
          disabled={attachedSetIds.length === 0}
          onChange={(event) => {
            onDocumentChange(
              setChangeActiveSetBeat(document, beatId, event.target.value),
            );
          }}
        >
          {attachedSetIds.length === 0 ? (
            <option value="">Attach a set to this scene first</option>
          ) : (
            attachedSetIds.map((setId) => {
              const set = librarySets.find((item) => item.id === setId);
              const label = set?.name ?? set?.title ?? setId;
              return (
                <option key={setId} value={setId}>
                  {label} ({setId})
                </option>
              );
            })
          )}
        </select>
      </div>

      {selectedSetId ? (
        <div
          className="space-y-1 rounded-md border border-border bg-muted/20 px-3 py-3"
          aria-label="Play-start present on this set"
        >
          <p className="text-sm font-medium">Play-start present on this set</p>
          <p className="text-sm text-muted-foreground">
            {playStartPresentLines.length > 0
              ? playStartPresentLines.join(" · ")
              : "No scene-cast characters are marked present on this set at play start."}
          </p>
          <p className="text-xs text-muted-foreground">
            {CHANGE_ACTIVE_SET_PLAY_START_READOUT_HELPER}
          </p>
        </div>
      ) : null}

      {selectedSetId && castCharacterIds.length > 0 ? (
        <div className="space-y-3">
          <div>
            <h3 className="text-sm font-medium">Start positions on target set</h3>
            <p className="text-xs text-muted-foreground">
              Scene cast on <strong>{targetSetLabel}</strong> —{" "}
              <strong>Keep current</strong> / <strong>Clear location</strong> per character
            </p>
          </div>
          <ul className="space-y-3" aria-label="Scene cast override rows">
            {castCharacterIds.map((characterId) => {
              const name = characterLabel(document, characterId);
              const playStartEntry =
                scene.characterSetPlayStart?.[characterId]?.[selectedSetId];
              const present = playStartEntry?.present === true;
              const currentLocationId = playStartEntry?.locationId;
              const currentLocation = currentLocationId
                ? locationsOnTarget.find((item) => item.id === currentLocationId)
                : undefined;
              const currentLocationLabel = currentLocation
                ? (currentLocation.name ?? currentLocation.title ?? currentLocationId)
                : null;
              const presenceHint = present
                ? currentLocationLabel
                  ? `Present · current ${currentLocationLabel}`
                  : "Present · no location"
                : "Not present on this set at play start";

              return (
                <li
                  key={characterId}
                  className="rounded-md border border-border px-3 py-3"
                  role="group"
                  aria-label={name}
                >
                  <div className="mb-2 space-y-0.5">
                    <p className="text-sm font-medium">{name}</p>
                    <p className="text-xs text-muted-foreground">{characterId}</p>
                    <p className="text-xs text-muted-foreground">{presenceHint}</p>
                  </div>
                  <div className="space-y-1">
                    <label
                      className="text-sm font-medium"
                      htmlFor={`change-active-set-override-${characterId}`}
                    >
                      Location override
                    </label>
                    <select
                      id={`change-active-set-override-${characterId}`}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                      value={overrideSelectValue(characterId, characterLocationOverrides)}
                      onChange={(event) => {
                        const raw = event.target.value;
                        const override =
                          raw === KEEP_CURRENT_VALUE
                            ? undefined
                            : raw === CLEAR_LOCATION_VALUE
                              ? null
                              : raw;
                        onDocumentChange(
                          setChangeActiveSetLocationOverride(
                            document,
                            beatId,
                            characterId,
                            override,
                          ),
                        );
                      }}
                    >
                      <option value={KEEP_CURRENT_VALUE}>Keep current</option>
                      <option value={CLEAR_LOCATION_VALUE}>Clear location</option>
                      {locationsOnTarget.map((location) => (
                        <option key={location.id} value={location.id}>
                          {location.name ?? location.title ?? location.id}
                        </option>
                      ))}
                    </select>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </div>
  );
}