import type { StoryGraphDocument } from "../story-document-types.js";
import { ContainerGroup } from "./container-group.js";
import { CharacterAttributesFields } from "./character-attributes-fields.js";
import { CharacterEditorHeader } from "./character-editor-header.js";
import { EditorContainerShell } from "./editor-container-shell.js";

const CHARACTER_PORTRAIT_COPY =
  "Portrait and equipment are not in this release. Export still includes Name, ID, and attributes.";

type CharacterContainerProps = {
  document: StoryGraphDocument;
  characterId: string;
  onDocumentChange: (next: StoryGraphDocument) => void;
  onCharacterIdChange?: (characterId: string) => void;
};

export function CharacterContainer({
  document,
  characterId,
  onDocumentChange,
  onCharacterIdChange,
}: CharacterContainerProps) {
  const character = (document.libraries.characters ?? []).find(
    (item) => item.id === characterId,
  );
  if (!character) {
    return (
      <p className="p-4 text-sm text-muted-foreground">
        This character is no longer in the story document.
      </p>
    );
  }

  return (
    <EditorContainerShell
      mode="character"
      exposeRegionLandmark={false}
      leftComplementaryLabel="Character stacks"
      rightComplementaryLabel="Attributes"
      leftWidthVariant="fields"
      rightWidthVariant="fields"
      left={
        <div className="space-y-4 p-4">
          <ContainerGroup title="About characters">
            <p className="text-sm text-muted-foreground">
              A character is a cast member in your story library. Changing a character&apos;s{" "}
              <strong className="font-medium text-foreground">ID</strong> updates every scene
              they&apos;re attached to and gate/effect paths that start with{" "}
              <code className="text-xs">characters.&#123;id&#125;</code>.
            </p>
          </ContainerGroup>
          <div className="rounded-md border border-dashed border-border p-3 text-sm" role="note">
            <strong className="text-foreground">Assets</strong>
            <p className="mt-1 text-muted-foreground">Portraits and character art are coming later.</p>
          </div>
          <div className="rounded-md border border-dashed border-border p-3 text-sm" role="note">
            <strong className="text-foreground">Skills</strong>
            <p className="mt-1 text-muted-foreground">Abilities and skill lists are coming later.</p>
          </div>
          <div className="rounded-md border border-dashed border-border p-3 text-sm" role="note">
            <strong className="text-foreground">Inventory</strong>
            <p className="mt-1 text-muted-foreground">Items and equipment are coming later.</p>
          </div>
          <div className="rounded-md border border-border bg-muted/30 p-3 text-sm" role="note">
            <strong className="text-foreground">Play-start presence</strong>
            <p className="mt-1 text-muted-foreground">
              <strong className="font-medium text-foreground">Present on set</strong> and location
              slots are configured per scene in <strong className="font-medium text-foreground">Characters</strong>, not on
              this screen.
            </p>
          </div>
        </div>
      }
      center={
        <div className="space-y-4 p-4" aria-label="Character summary">
          <CharacterEditorHeader character={character} />
          <p className="max-w-md text-sm text-muted-foreground">{CHARACTER_PORTRAIT_COPY}</p>
        </div>
      }
      right={
        <div className="space-y-4 p-4">
          <CharacterAttributesFields
            document={document}
            characterId={characterId}
            onDocumentChange={onDocumentChange}
            onCharacterIdChange={onCharacterIdChange}
          />
        </div>
      }
    />
  );
}