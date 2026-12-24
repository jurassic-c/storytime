export const EMPTY_NARRATION_COPY = "No narration text.";

export type NarrationPanelProps = {
  narrationText: string | null;
};

export function NarrationPanel({ narrationText }: NarrationPanelProps) {
  if (!narrationText) {
    return (
      <p className="text-base italic text-muted-foreground">{EMPTY_NARRATION_COPY}</p>
    );
  }

  return <p className="text-base leading-relaxed">{narrationText}</p>;
}