import type { PlayChoiceView } from "@storytime/play-runtime";

import { Button } from "@/components/ui/button";

export type ChoiceOptionsListProps = {
  choices: PlayChoiceView[];
  onSelectPath: (edgeId: string) => void;
};

export function ChoiceOptionsList({ choices, onSelectPath }: ChoiceOptionsListProps) {
  if (choices.length === 0) {
    return null;
  }

  return (
    <div className="space-y-2" role="group" aria-label="Choose an option">
      <p className="text-sm font-medium text-foreground">Options</p>
      <div className="flex flex-col gap-2">
        {choices.map((choice) => (
          <Button
            key={choice.edgeId}
            type="button"
            variant="secondary"
            className={
              choice.disabled
                ? "min-h-11 w-full justify-between border border-dashed bg-muted text-foreground disabled:pointer-events-none disabled:opacity-100"
                : "min-h-11 w-full justify-between"
            }
            disabled={choice.disabled}
            aria-disabled={choice.disabled ? true : undefined}
            onClick={() => onSelectPath(choice.edgeId)}
          >
            <span className="flex flex-col items-start text-left text-foreground">
              <span>
                <span className="mr-2 font-semibold text-foreground">{choice.label}</span>
              </span>
              {choice.disabled && choice.reason ? (
                <span className="gate-reason text-sm text-muted-foreground">{choice.reason}</span>
              ) : null}
            </span>
            <span aria-hidden="true">→</span>
          </Button>
        ))}
      </div>
    </div>
  );
}