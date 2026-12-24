import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import type { StoryGraphDocument } from "../story-document-types.js";
import { AttributeValueField } from "../entity-attributes/attribute-value-field.js";
import { TypeFieldDefinitionsPanel } from "../entity-attributes/type-field-definitions-panel.js";
import {
  addStoryAttributeDefinition,
  removeStoryAttributeDefinition,
  setStoryAttributeValue,
  updateStoryAttributeDefinitionWithTypeChange,
  type EntityAttributeDefinition,
} from "../story-graph-mutations.js";

type StorySettingsAttributesFieldsProps = {
  storyId: string;
  document: StoryGraphDocument;
  name: string;
  onNameChange: (nextName: string) => void;
  onDocumentChange: (next: StoryGraphDocument) => void;
};

export function StorySettingsAttributesFields({
  storyId,
  document,
  name,
  onNameChange,
  onDocumentChange,
}: StorySettingsAttributesFieldsProps) {
  const [copyLabel, setCopyLabel] = useState("Copy ID");
  const [integerErrors, setIntegerErrors] = useState<Record<string, string | null>>({});

  const definitions = useMemo(
    () => (document.entityAttributeDefinitions?.story ?? []) as EntityAttributeDefinition[],
    [document.entityAttributeDefinitions?.story],
  );

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(storyId);
      setCopyLabel("Copied");
      window.setTimeout(() => setCopyLabel("Copy ID"), 1500);
    } catch {
      setCopyLabel("Copy failed");
      window.setTimeout(() => setCopyLabel("Copy ID"), 1500);
    }
  };

  return (
    <section className="space-y-5" aria-labelledby="story-settings-attributes-heading">
      <h2 id="story-settings-attributes-heading" className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        Attributes
      </h2>
      <p className="text-sm text-muted-foreground">
        Story identity and custom fields for this document. There is only one Story instance.
      </p>
      <div className="space-y-2">
        <Label htmlFor="story-attr-name">
          Name <span className="text-xs font-normal text-muted-foreground">Built-in</span>
        </Label>
        <Input
          id="story-attr-name"
          type="text"
          className="min-h-11"
          value={name}
          onChange={(event) => onNameChange(event.target.value)}
        />
        <p className="text-sm text-muted-foreground">
          Replaces the former story title. Shown in your stories list and play chrome.
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="story-attr-id">
          ID <span className="text-xs font-normal text-muted-foreground">Built-in</span>
        </Label>
        <div className="flex gap-2">
          <Input
            id="story-attr-id"
            type="text"
            value={storyId}
            readOnly
            className="min-h-11 font-mono"
            spellCheck={false}
            aria-readonly="true"
          />
          <Button
            type="button"
            variant="outline"
            className="min-h-11 shrink-0"
            onClick={() => void handleCopyId()}
          >
            {copyLabel}
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          Stable story identifier from the server. It cannot be changed here.
        </p>
      </div>
      {definitions.length > 0 ? (
        <div className="space-y-4">
          {definitions.map((definition) => {
            const value = document.storyAttributeValues?.[definition.machineName];
            const inputId = `story-attr-${definition.machineName}`;
            return (
              <AttributeValueField
                key={definition.machineName}
                definitionLabel={definition.label}
                valueType={definition.valueType}
                value={value}
                inputId={inputId}
                integerError={integerErrors[definition.machineName] ?? null}
                onChange={(next) => {
                  if (
                    definition.valueType === "integer" &&
                    next !== undefined &&
                    typeof next === "number" &&
                    !Number.isInteger(next)
                  ) {
                    setIntegerErrors((prior) => ({
                      ...prior,
                      [definition.machineName]: "Whole numbers only.",
                    }));
                    return;
                  }
                  setIntegerErrors((prior) => ({
                    ...prior,
                    [definition.machineName]: null,
                  }));
                  onDocumentChange(
                    setStoryAttributeValue(document, definition.machineName, next),
                  );
                }}
              />
            );
          })}
        </div>
      ) : null}
      <TypeFieldDefinitionsPanel
        storyTitle={document.title}
        document={document}
        definitions={definitions}
        entityKind="story"
        onAdd={(definition) => {
          onDocumentChange(addStoryAttributeDefinition(document, definition));
        }}
        onUpdate={(machineName, patch) => {
          onDocumentChange(
            updateStoryAttributeDefinitionWithTypeChange(document, machineName, patch),
          );
        }}
        onRemove={(machineName) => {
          onDocumentChange(removeStoryAttributeDefinition(document, machineName));
        }}
      />
    </section>
  );
}