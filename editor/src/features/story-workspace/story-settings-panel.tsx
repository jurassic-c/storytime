import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { StorySettingsAttributesFields } from "./containers/story-settings-attributes-fields.js";
import type { StoryGraphDocument } from "./story-document-types.js";

type StorySettingsPanelProps = {
  storyId: string;
  title: string;
  version: string;
  document: StoryGraphDocument;
  onTitleChange: (nextTitle: string) => void;
  onDocumentChange: (next: StoryGraphDocument) => void;
  onClose: () => void;
};

/**
 * Story settings overlay — Name, read-only Story ID, and story-scoped attributes (E-04).
 */
export function StorySettingsPanel({
  storyId,
  title,
  version,
  document,
  onTitleChange,
  onDocumentChange,
  onClose,
}: StorySettingsPanelProps) {
  return (
    <main
      className="mx-auto flex w-full max-w-md flex-1 flex-col p-6"
      aria-labelledby="story-settings-heading"
    >
      <h1 id="story-settings-heading" className="mb-5 text-xl font-semibold tracking-tight">
        Story settings
      </h1>
      <div className="space-y-8">
        <section className="space-y-5" aria-labelledby="story-settings-general-heading">
          <h2
            id="story-settings-general-heading"
            className="text-sm font-semibold uppercase tracking-wide text-muted-foreground"
          >
            General
          </h2>
          <div className="space-y-2">
            <Label htmlFor="story-version">Version</Label>
            <Input
              id="story-version"
              type="text"
              value={version}
              readOnly
              className="min-h-11"
              aria-readonly="true"
            />
            <p className="text-sm text-muted-foreground">
              Semver for export compatibility. Bumped manually later.
            </p>
          </div>
          <p className="text-sm text-muted-foreground">
            Team sharing, export, and delete live here in later slices.
          </p>
        </section>
        <StorySettingsAttributesFields
          storyId={storyId}
          document={document}
          name={title}
          onNameChange={onTitleChange}
          onDocumentChange={onDocumentChange}
        />
      </div>
      <div className="mt-8">
        <Button type="button" variant="outline" className="min-h-11" onClick={onClose}>
          Close
        </Button>
      </div>
    </main>
  );
}