import { useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";

import type { StoryGraphDocument } from "../story-document-types.js";
import { locationDisplayName, setDisplayName } from "../entity-display-name.js";
import { buildLocationEditorPath } from "../workspace-navigation.js";
import {
  createLocationOnSet,
  listLocationsOnSet,
} from "../story-graph-mutations.js";
import { ContainerGroup } from "./container-group.js";
import {
  CreateLocationDialog,
  createLocationDialogSetLabel,
} from "./create-location-dialog.js";

type SetLocationsPanelProps = {
  document: StoryGraphDocument;
  storyId: string;
  sceneId: string;
  setId: string;
  storyTitle: string;
  onDocumentChange: (next: StoryGraphDocument) => void;
};

export function SetLocationsPanel({
  document,
  storyId,
  sceneId,
  setId,
  storyTitle,
  onDocumentChange,
}: SetLocationsPanelProps) {
  const [createOpen, setCreateOpen] = useState(false);

  const set = useMemo(
    () => (document.libraries.sets ?? []).find((item) => item.id === setId),
    [document.libraries.sets, setId],
  );

  const locations = useMemo(
    () => listLocationsOnSet(document, setId),
    [document, setId],
  );

  if (!set) {
    return null;
  }

  const setLabel = createLocationDialogSetLabel(set);
  const listLabel = `Locations on ${setDisplayName(set)}`;

  return (
    <ContainerGroup title="Locations">
      <p className="text-sm text-muted-foreground">
        On this set · spots characters can occupy during play
      </p>
      {locations.length === 0 ? (
        <div className="mt-3 rounded-md border border-dashed border-border bg-muted/30 p-4 text-sm text-muted-foreground">
          <strong className="font-medium text-foreground">No locations yet.</strong> Create a
          location to define where characters can stand on this set—for example,{" "}
          <em>Pier rail</em> or <em>Bait shack entrance</em>.
        </div>
      ) : (
        <ul className="mt-3 space-y-2" aria-label={listLabel}>
          {locations.map((location) => (
            <li
              key={location.id}
              className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {locationDisplayName(location)}
                </p>
                <p className="truncate font-mono text-xs text-muted-foreground">{location.id}</p>
              </div>
              <Button type="button" variant="secondary" size="sm" className="shrink-0" asChild>
                <Link
                  to={buildLocationEditorPath(storyId, sceneId, setId, location.id)}
                  aria-label={`Edit ${locationDisplayName(location)}`}
                >
                  Edit
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3">
        <Button type="button" variant="outline" size="sm" onClick={() => setCreateOpen(true)}>
          Create location
        </Button>
      </div>
      <CreateLocationDialog
        open={createOpen}
        storyTitle={storyTitle}
        setName={setLabel}
        setId={setId}
        existingLocationIds={locations.map((location) => location.id)}
        onOpenChange={setCreateOpen}
        onCreate={(input) => {
          onDocumentChange(createLocationOnSet(document, setId, input));
        }}
      />
    </ContainerGroup>
  );
}