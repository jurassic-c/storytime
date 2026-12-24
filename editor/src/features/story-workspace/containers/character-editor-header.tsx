import type { StoryCharacterRecord } from "../story-document-types.js";
import { setDisplayName } from "../entity-display-name.js";

type CharacterEditorHeaderProps = {
  character: StoryCharacterRecord;
};

export function CharacterEditorHeader({ character }: CharacterEditorHeaderProps) {
  const title = setDisplayName(character);
  return (
    <header className="mb-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="font-mono text-xs text-muted-foreground">Character · {character.id}</p>
    </header>
  );
}