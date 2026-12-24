import { useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

import { collectLocationUsages } from "../location-usage-index.js";
import type { StoryGraphDocument } from "../story-document-types.js";
import { deleteLocationFromSet } from "../story-graph-mutations.js";
import { ContainerGroup } from "./container-group.js";
import { DeleteLocationDialog } from "./delete-location-dialog.js";
import { EditorContainerShell } from "./editor-container-shell.js";
import { LocationAttributesFields } from "./location-attributes-fields.js";
import { LocationEditorHeader } from "./location-editor-header.js";

const PLACEMENT_COPY =
  "Present on set and location on this set slots are authored per scene in Characters (and optional location overrides on set-cut beats)—not on this screen.";

type LocationContainerProps = {
  document: StoryGraphDocument;
  storyId: string;
  sceneId: string;
  setId: string;
  locationId: string;
  onDocumentChange: (next: StoryGraphDocument) => void;
  onLocationIdChange?: (locationId: string) => void;
  onDeleted?: () => void;
};

export function LocationContainer({
  document,
  storyId,
  sceneId,
  setId,
  locationId,
  onDocumentChange,
  onLocationIdChange,
  onDeleted,
}: LocationContainerProps) {
  const deleteTriggerRef = useRef<HTMLButtonElement>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const set = useMemo(
    () => (document.libraries.sets ?? []).find((item) => item.id === setId),
    [document.libraries.sets, setId],
  );
  const location = useMemo(
    () => set?.locations?.find((item) => item.id === locationId) ?? null,
    [locationId, set?.locations],
  );

  if (!set || !location) {
    return (
      <p className="p-4 text-sm text-muted-foreground">
        This location is no longer on the set.
      </p>
    );
  }

  const usages = collectLocationUsages(document, setId, locationId);

  return (
    <>
    <EditorContainerShell
      mode="location"
      exposeRegionLandmark={false}
      leftComplementaryLabel="About locations"
      rightComplementaryLabel="Attributes"
      leftWidthVariant="fields"
      rightWidthVariant="fields"
      left={
        <div className="space-y-4 p-4">
          <ContainerGroup title="About locations">
            <p className="text-sm text-muted-foreground">
              A location is a spot inside a set. Changing this location&apos;s{" "}
              <strong className="font-medium text-foreground">ID</strong> updates play-start
              location slots, cut overrides, and move targets that pointed at{" "}
              <code className="text-xs">{location.id}</code> on set{" "}
              <code className="text-xs">{setId}</code>.
            </p>
          </ContainerGroup>
        </div>
      }
      center={
        <div className="space-y-4 p-4" aria-label="Location summary">
          <LocationEditorHeader location={location} setId={setId} />
          <p className="max-w-md text-sm text-muted-foreground">{PLACEMENT_COPY}</p>
          <div className="border-t pt-4">
            <Button
              ref={deleteTriggerRef}
              type="button"
              variant="outline"
              size="sm"
              className="text-destructive hover:text-destructive"
              onClick={() => setDeleteOpen(true)}
            >
              Delete location
            </Button>
          </div>
        </div>
      }
      right={
        <div className="space-y-4 p-4">
          <LocationAttributesFields
            document={document}
            setId={setId}
            locationId={locationId}
            onDocumentChange={onDocumentChange}
            onLocationIdChange={onLocationIdChange}
          />
        </div>
      }
    />
    <DeleteLocationDialog
      open={deleteOpen}
      set={set}
      location={location}
      usages={usages}
      onOpenChange={setDeleteOpen}
      returnFocusRef={deleteTriggerRef}
      onConfirm={() => {
        onDocumentChange(deleteLocationFromSet(document, setId, locationId));
        onDeleted?.();
      }}
    />
  </>
  );
}