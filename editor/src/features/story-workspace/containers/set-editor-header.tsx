import type { StorySetRecord } from "../story-document-types.js";
import { setDisplayName } from "../entity-display-name.js";

type SetEditorHeaderProps = {
  set: StorySetRecord;
};

export function SetEditorHeader({ set }: SetEditorHeaderProps) {
  const title = setDisplayName(set);
  return (
    <header className="mb-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="font-mono text-xs text-muted-foreground">Set · {set.id}</p>
    </header>
  );
}