import type { StoryLocationRecord } from "../story-document-types.js";
import { locationDisplayName } from "../entity-display-name.js";

type LocationEditorHeaderProps = {
  location: StoryLocationRecord;
  setId: string;
};

export function LocationEditorHeader({ location, setId }: LocationEditorHeaderProps) {
  const title = locationDisplayName(location);
  return (
    <header className="mb-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="font-mono text-xs text-muted-foreground">
        Location · {location.id} · set {setId}
      </p>
    </header>
  );
}