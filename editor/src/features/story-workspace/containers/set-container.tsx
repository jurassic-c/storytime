import type { StoryGraphDocument } from "../story-document-types.js";
import { ContainerGroup } from "./container-group.js";
import { EditorContainerShell } from "./editor-container-shell.js";
import { SetAttributesFields } from "./set-attributes-fields.js";
import { SetEditorHeader } from "./set-editor-header.js";
import { SetLocationsPanel } from "./set-locations-panel.js";

const SET_EXTRAS_COPY =
  "Background art and stage visuals are not in this release. Export still includes set Name and ID.";

type SetContainerProps = {
  document: StoryGraphDocument;
  storyId: string;
  sceneId: string;
  setId: string;
  storyTitle: string;
  onDocumentChange: (next: StoryGraphDocument) => void;
  onSetIdChange?: (setId: string) => void;
};

export function SetContainer({
  document,
  storyId,
  sceneId,
  setId,
  storyTitle,
  onDocumentChange,
  onSetIdChange,
}: SetContainerProps) {
  const set = (document.libraries.sets ?? []).find((item) => item.id === setId);
  if (!set) {
    return (
      <p className="p-4 text-sm text-muted-foreground">
        This set is no longer in the story document.
      </p>
    );
  }

  return (
    <EditorContainerShell
      mode="set"
      exposeRegionLandmark={false}
      leftComplementaryLabel="Set info"
      rightComplementaryLabel="Extras"
      leftWidthVariant="fields"
      rightWidthVariant="helper-only"
      left={
        <div className="p-4">
          <ContainerGroup title="About sets">
            <p className="text-sm text-muted-foreground">
              A set is the dramatic stage for a scene (for example, a car interior or tavern floor).
              This catalog is shared across the story. Changing a set&apos;s{" "}
              <strong className="font-medium text-foreground">ID</strong> updates every scene that
              attaches or activates it.
            </p>
          </ContainerGroup>
        </div>
      }
      center={
        <div className="space-y-4 p-4" aria-label="Set identity">
          <SetEditorHeader set={set} />
          <SetAttributesFields
            document={document}
            setId={setId}
            onDocumentChange={onDocumentChange}
            onSetIdChange={onSetIdChange}
          />
          <SetLocationsPanel
            document={document}
            storyId={storyId}
            sceneId={sceneId}
            setId={setId}
            storyTitle={storyTitle}
            onDocumentChange={onDocumentChange}
          />
        </div>
      }
      right={
        <div className="p-4">
          <ContainerGroup title="Extras">
            <p className="text-sm text-muted-foreground">{SET_EXTRAS_COPY}</p>
          </ContainerGroup>
        </div>
      }
    />
  );
}